-- =============================================================================
-- Migration 007: Align Live public.users RLS With No-Admin-Approval Auth Flow
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (follow-up after prior executed Migration 006)
-- Safety Guarantees:
--   - Transactional (BEGIN; ... COMMIT;) and idempotent.
--   - Preserves ALL existing student, staff, and achievement records.
--   - Does NOT drop approval columns or run DELETE / TRUNCATE / DROP TABLE.
--   - Continues protecting approval_status, approved_by, approved_at, and
--     rejection_reason against updates by non-Admin authenticated users.
--   - Drops get_current_users_rls_context() WITHOUT CASCADE so unexpected live
--     dependencies abort safely instead of being silently dropped.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ACTIVATE ANY PENDING-APPROVAL STUDENT ROWS WITHOUT TOUCHING DEACTIVATED ROWS
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'users'
          AND column_name = 'approval_status'
    ) THEN
        UPDATE public.users
        SET is_active = true,
            approval_status = 'Approved'
        WHERE role = 'Student'
          AND approval_status = 'Pending'
          AND is_active = false;
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. REMOVE UNUSED PENDING-APPROVAL QUEUE INDEX (KEEP METADATA COLUMNS)
-- -----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_users_pending_approval;

-- -----------------------------------------------------------------------------
-- 3. REPLACE RLS HELPER SAFELY (DROP DEPENDENT POLICIES & TRIGGER FIRST)
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_guard_users_privileged_fields ON public.users;
DROP POLICY IF EXISTS "Users can select permitted profiles" ON public.users;
DROP POLICY IF EXISTS "Users can update own non-privileged profile" ON public.users;
DROP POLICY IF EXISTS "Admins can manage user records" ON public.users;

DROP FUNCTION IF EXISTS public.get_current_users_rls_context();

CREATE FUNCTION public.get_current_users_rls_context()
RETURNS TABLE (
    user_id INTEGER,
    role TEXT,
    dept_id INTEGER,
    is_active BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT u.user_id, u.role, u.dept_id, u.is_active
    FROM public.users u
    WHERE u.auth_id = auth.uid()
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_current_users_rls_context() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_current_users_rls_context() TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. RECREATE public.users RLS POLICIES WITHOUT approval_status GATES
--    OR CROSS-STUDENT SELECT ACCESS
-- -----------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select permitted profiles"
ON public.users FOR SELECT
TO authenticated
USING (
    auth_id = auth.uid()
    OR EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND (
              ctx.role IN ('Admin', 'Coordinator')
              OR (ctx.role = 'Hod' AND ctx.dept_id IS NOT NULL AND public.users.dept_id = ctx.dept_id)
          )
    )
);

CREATE POLICY "Users can update own non-privileged profile"
ON public.users FOR UPDATE
TO authenticated
USING (
    auth_id = auth.uid()
    AND COALESCE(is_active, false) = true
    AND role IN ('Student', 'Coordinator', 'Hod', 'Admin')
)
WITH CHECK (
    auth_id = auth.uid()
    AND COALESCE(is_active, false) = true
    AND role IN ('Student', 'Coordinator', 'Hod', 'Admin')
);

CREATE POLICY "Admins can manage user records"
ON public.users FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE ctx.role = 'Admin'
          AND COALESCE(ctx.is_active, false) = true
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE ctx.role = 'Admin'
          AND COALESCE(ctx.is_active, false) = true
    )
);

-- -----------------------------------------------------------------------------
-- 5. UPDATE PRIVILEGED COLUMN GUARD TRIGGER FUNCTION
--    Continues protecting approval_status, approved_by, approved_at, and
--    rejection_reason alongside identity, role, dept_id, and activation fields.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_users_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_jwt_role TEXT;
    v_actor_role TEXT;
    v_actor_active BOOLEAN;
BEGIN
    v_jwt_role := COALESCE(
        NULLIF(current_setting('request.jwt.claim.role', true), ''),
        NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), '')
    );

    -- Trusted server/service_role or direct SQL admin session without end-user auth.uid()
    IF v_jwt_role = 'service_role' OR auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT ctx.role, ctx.is_active
    INTO v_actor_role, v_actor_active
    FROM public.get_current_users_rls_context() ctx;

    IF v_actor_role = 'Admin' AND COALESCE(v_actor_active, false) = true THEN
        RETURN NEW;
    END IF;

    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.auth_id IS DISTINCT FROM OLD.auth_id
       OR NEW.usn_or_emp_id IS DISTINCT FROM OLD.usn_or_emp_id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.dept_id IS DISTINCT FROM OLD.dept_id
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
        RAISE EXCEPTION 'Forbidden: Only institutional Administrators may modify role, activation, approval metadata, USN, email, or department.'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_users_privileged_fields
    BEFORE UPDATE ON public.users
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_users_privileged_fields();

COMMIT;

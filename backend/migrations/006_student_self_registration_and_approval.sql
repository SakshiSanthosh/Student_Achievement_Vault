-- =============================================================================
-- Migration 006: Student Self-Registration Duplicate Guards & Users RLS
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public.users schema)
-- Prerequisite: Migrations 001, 002, 004, 005.
-- Safety Guarantees:
--   - Preserves ALL existing student, staff, and achievement rows untouched.
--   - Does NOT require college administrator approval for student registration;
--     students verify their institutional email via Supabase Auth and sign in.
--   - Does NOT touch storage.objects or disable RLS.
--   - Transactional (BEGIN; ... COMMIT;) and safely idempotent.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. SAFE CONCURRENCY-SAFE UNIQUE INDEXES FOR EMAIL AND USN (CONDITIONAL)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_dup_emails BIGINT;
    v_dup_usns BIGINT;
BEGIN
    SELECT COUNT(*) INTO v_dup_emails
    FROM (
        SELECT lower(trim(email)) AS norm_email
        FROM public.users
        WHERE email IS NOT NULL AND length(trim(email)) > 0
        GROUP BY lower(trim(email))
        HAVING COUNT(*) > 1
    ) d;

    IF v_dup_emails = 0 THEN
        CREATE UNIQUE INDEX IF NOT EXISTS ux_users_email_lower
            ON public.users (lower(trim(email)))
            WHERE email IS NOT NULL AND length(trim(email)) > 0;
    ELSE
        RAISE NOTICE 'Skipped ux_users_email_lower: % duplicate normalized emails already exist.', v_dup_emails;
    END IF;

    SELECT COUNT(*) INTO v_dup_usns
    FROM (
        SELECT upper(trim(usn_or_emp_id)) AS norm_usn
        FROM public.users
        WHERE usn_or_emp_id IS NOT NULL AND length(trim(usn_or_emp_id)) > 0
        GROUP BY upper(trim(usn_or_emp_id))
        HAVING COUNT(*) > 1
    ) u;

    IF v_dup_usns = 0 THEN
        CREATE UNIQUE INDEX IF NOT EXISTS ux_users_usn_upper
            ON public.users (upper(trim(usn_or_emp_id)))
            WHERE usn_or_emp_id IS NOT NULL AND length(trim(usn_or_emp_id)) > 0;
    ELSE
        RAISE NOTICE 'Skipped ux_users_usn_upper: % duplicate normalized USNs already exist.', v_dup_usns;
    END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 2. NON-RECURSIVE RLS HELPER & ROW LEVEL SECURITY ON public.users
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_current_users_rls_context()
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

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can select permitted profiles" ON public.users;
DROP POLICY IF EXISTS "Users can update own non-privileged profile" ON public.users;
DROP POLICY IF EXISTS "Admins can manage user records" ON public.users;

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
-- 3. PRIVILEGED COLUMN UPDATE GUARD TRIGGER ON public.users
-- Prevents students/coordinators/HODs from altering role, is_active, auth_id,
-- usn_or_emp_id, email, or dept_id even via direct Supabase client updates.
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
       OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
        RAISE EXCEPTION 'Forbidden: Only institutional Administrators may modify role, activation status, USN, email, or department.'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_users_privileged_fields ON public.users;
CREATE TRIGGER trg_guard_users_privileged_fields
    BEFORE UPDATE ON public.users
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_users_privileged_fields();

COMMIT;

-- =============================================================================
-- REVERSIBLE ROLLBACK REFERENCE (Manual use only if reverting Migration 006):
-- BEGIN;
--   DROP TRIGGER IF EXISTS trg_guard_users_privileged_fields ON public.users;
--   DROP FUNCTION IF EXISTS public.guard_users_privileged_fields();
--   DROP POLICY IF EXISTS "Users can select permitted profiles" ON public.users;
--   DROP POLICY IF EXISTS "Users can update own non-privileged profile" ON public.users;
--   DROP POLICY IF EXISTS "Admins can manage user records" ON public.users;
--   DROP FUNCTION IF EXISTS public.get_current_users_rls_context();
--   DROP INDEX IF EXISTS public.ux_users_email_lower;
--   DROP INDEX IF EXISTS public.ux_users_usn_upper;
-- COMMIT;
-- =============================================================================

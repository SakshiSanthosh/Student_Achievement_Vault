-- =============================================================================
-- Migration 010: Enforce Strict Demo vs Real Isolation Across RLS & Storage Helpers
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public schema ONLY — ZERO storage.objects DDL)
-- Prerequisites: Migration 009 (is_demo column + backfill) must be applied first.
-- Safety Guarantees:
--   - Transactional (BEGIN; ... COMMIT;) and idempotent.
--   - Does NOT touch storage.objects table ownership or Storage policies directly
--     (safe to execute as `postgres` in Supabase SQL Editor; avoids 42501 owner error).
--   - Drops get_current_users_rls_context() WITHOUT CASCADE after dropping only its
--     known dependent policies and trigger.
--   - Fixes live role casing bug: supports both 'Hod' and 'HOD' across RLS & Storage.
--   - Enforces COALESCE(ctx.is_demo, false) = COALESCE(record.is_demo, false) across
--     public.users, public.participations, public domain tables (AS RESTRICTIVE), and
--     all 5 Storage authorization helpers.
--   - Does NOT delete, truncate, or drop any table or institutional record.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. PREFLIGHT: VERIFY MIGRATION 009 (`is_demo`) IS ALREADY APPLIED
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tbl TEXT;
BEGIN
    FOREACH v_tbl IN ARRAY ARRAY['users', 'achievements', 'teams', 'posters', 'poster_templates', 'report_log']
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = v_tbl
              AND column_name = 'is_demo'
        ) THEN
            RAISE EXCEPTION 'Migration 010 aborted: public.% is missing column is_demo. Run Migration 009 before Migration 010.', v_tbl;
        END IF;
    END LOOP;
    IF to_regclass('public.participations') IS NOT NULL
       AND NOT EXISTS (
           SELECT 1
           FROM information_schema.columns
           WHERE table_schema = 'public'
             AND table_name = 'participations'
             AND column_name = 'is_demo'
       ) THEN
        RAISE EXCEPTION 'Migration 010 aborted: public.participations is missing column is_demo. Run Migration 009 before Migration 010.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. REPLACE `get_current_users_rls_context()` TO INCLUDE `is_demo` (NO CASCADE)
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_guard_users_privileged_fields ON public.users;
DROP POLICY IF EXISTS "Users can select permitted profiles" ON public.users;
DROP POLICY IF EXISTS "Users can update own non-privileged profile" ON public.users;
DROP POLICY IF EXISTS "Admins can manage user records" ON public.users;

-- Drop prior Section 4 restrictive policies (if re-running Migration 010) so
-- repeat idempotent execution never fails on DROP FUNCTION without CASCADE.
DROP POLICY IF EXISTS "Isolate demo and real scope achievements" ON public.achievements;
DROP POLICY IF EXISTS "Isolate demo and real scope teams" ON public.teams;
DROP POLICY IF EXISTS "Isolate demo and real scope team_members" ON public.team_members;
DROP POLICY IF EXISTS "Isolate demo and real scope posters" ON public.posters;
DROP POLICY IF EXISTS "Isolate demo and real scope poster_achievements" ON public.poster_achievements;
DROP POLICY IF EXISTS "Isolate demo and real scope poster_templates" ON public.poster_templates;
DROP POLICY IF EXISTS "Isolate demo and real scope report_log" ON public.report_log;
DROP POLICY IF EXISTS "Isolate demo and real scope verification" ON public.verification;
DROP POLICY IF EXISTS "Isolate demo and real scope coordinator_assignments" ON public.coordinator_category_assignments;

DO $$
BEGIN
    IF to_regclass('public.participations') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS "Students can manage own participations" ON public.participations';
        EXECUTE 'DROP POLICY IF EXISTS "Admins can manage participations" ON public.participations';
    END IF;
END;
$$;

-- Abort safely before DROP FUNCTION if any unexpected live policy/view/object
-- still depends on get_current_users_rls_context(), avoiding silent CASCADE drops.
DO $$
DECLARE
    v_fn_oid OID := to_regprocedure('public.get_current_users_rls_context()');
    v_dep_list TEXT;
BEGIN
    IF v_fn_oid IS NOT NULL THEN
        SELECT string_agg(
            CASE d.classid
                WHEN 'pg_policy'::regclass THEN
                    COALESCE(
                        (SELECT 'policy "' || pol.polname || '" on ' || c.relnamespace::regnamespace::text || '.' || c.relname
                         FROM pg_policy pol JOIN pg_class c ON c.oid = pol.polrelid WHERE pol.oid = d.objid),
                        'policy oid ' || d.objid::text
                    )
                WHEN 'pg_rewrite'::regclass THEN
                    COALESCE(
                        (SELECT 'view/rule on ' || c.relnamespace::regnamespace::text || '.' || c.relname
                         FROM pg_rewrite rw JOIN pg_class c ON c.oid = rw.ev_class WHERE rw.oid = d.objid),
                        'rewrite oid ' || d.objid::text
                    )
                ELSE
                    (SELECT relname FROM pg_class WHERE oid = d.classid) || ' oid ' || d.objid::text
            END,
            ', '
        )
        INTO v_dep_list
        FROM pg_depend d
        WHERE d.refobjid = v_fn_oid
          AND d.deptype IN ('n', 'a');

        IF v_dep_list IS NOT NULL THEN
            RAISE EXCEPTION 'Migration 010 aborted (non-cascading drop guard): unexpected objects still depend on public.get_current_users_rls_context(): %', v_dep_list;
        END IF;
    END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.get_current_users_rls_context();

CREATE FUNCTION public.get_current_users_rls_context()
RETURNS TABLE (
    user_id INTEGER,
    role TEXT,
    dept_id INTEGER,
    is_active BOOLEAN,
    is_demo BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT u.user_id, u.role, u.dept_id, u.is_active, u.is_demo
    FROM public.users u
    WHERE u.auth_id = auth.uid()
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_current_users_rls_context() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_current_users_rls_context() TO authenticated;

-- -----------------------------------------------------------------------------
-- 2. RECREATE `public.users` RLS POLICIES WITH STRICT `is_demo` ISOLATION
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
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.users.is_demo, false)
          AND (
              ctx.role IN ('Admin', 'Coordinator')
              OR (ctx.role IN ('Hod', 'HOD') AND ctx.dept_id IS NOT NULL AND public.users.dept_id = ctx.dept_id)
          )
    )
);

CREATE POLICY "Users can update own non-privileged profile"
ON public.users FOR UPDATE
TO authenticated
USING (
    auth_id = auth.uid()
    AND COALESCE(is_active, false) = true
    AND role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
)
WITH CHECK (
    auth_id = auth.uid()
    AND COALESCE(is_active, false) = true
    AND role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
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
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.users.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE ctx.role = 'Admin'
          AND COALESCE(ctx.is_active, false) = true
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.users.is_demo, false)
    )
);

-- Refresh guard trigger function against the newly recreated get_current_users_rls_context() signature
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
       OR NEW.is_demo IS DISTINCT FROM OLD.is_demo
       OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
        RAISE EXCEPTION 'Forbidden: Only institutional Administrators may modify role, activation, environment scope, approval metadata, USN, email, or department.'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_users_privileged_fields
    BEFORE UPDATE ON public.users
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_users_privileged_fields();

-- -----------------------------------------------------------------------------
-- 3. RECREATE `public.participations` RLS POLICIES WITH `is_demo` ISOLATION
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.participations') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.participations ENABLE ROW LEVEL SECURITY';

        EXECUTE $sql$
            CREATE POLICY "Students can manage own participations"
            ON public.participations FOR ALL
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1
                    FROM public.get_current_users_rls_context() ctx
                    WHERE ctx.user_id = participations.student_id
                      AND ctx.role = 'Student'
                      AND COALESCE(ctx.is_active, false) = true
                      AND COALESCE(ctx.is_demo, false) = COALESCE(participations.is_demo, false)
                )
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1
                    FROM public.get_current_users_rls_context() ctx
                    WHERE ctx.user_id = participations.student_id
                      AND ctx.role = 'Student'
                      AND COALESCE(ctx.is_active, false) = true
                      AND COALESCE(ctx.is_demo, false) = COALESCE(participations.is_demo, false)
                )
            );
        $sql$;

        EXECUTE $sql$
            CREATE POLICY "Admins can manage participations"
            ON public.participations FOR ALL
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1
                    FROM public.get_current_users_rls_context() ctx
                    WHERE ctx.role = 'Admin'
                      AND COALESCE(ctx.is_active, false) = true
                      AND COALESCE(ctx.is_demo, false) = COALESCE(participations.is_demo, false)
                )
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1
                    FROM public.get_current_users_rls_context() ctx
                    WHERE ctx.role = 'Admin'
                      AND COALESCE(ctx.is_active, false) = true
                      AND COALESCE(ctx.is_demo, false) = COALESCE(participations.is_demo, false)
                )
            );
        $sql$;
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. ADD RESTRICTIVE `is_demo` ISOLATION GUARD POLICIES ON ALL DOMAIN TABLES
--    Restrictive policies are AND-ed with any existing permissive policies,
--    preventing direct PostgREST cross-environment reads/writes while denying
--    inactive users and deprecated Faculty accounts.
-- -----------------------------------------------------------------------------
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Isolate demo and real scope achievements" ON public.achievements;
CREATE POLICY "Isolate demo and real scope achievements"
ON public.achievements AS RESTRICTIVE FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.achievements.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.achievements.is_demo, false)
    )
);

ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Isolate demo and real scope teams" ON public.teams;
CREATE POLICY "Isolate demo and real scope teams"
ON public.teams AS RESTRICTIVE FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.teams.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.teams.is_demo, false)
    )
);

-- Junction/child tables below intentionally omit redundant `is_demo` columns;
-- isolation is enforced directly through their foreign-key parent tables.
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Isolate demo and real scope team_members" ON public.team_members;
CREATE POLICY "Isolate demo and real scope team_members"
ON public.team_members AS RESTRICTIVE FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        JOIN public.teams t ON t.team_id = public.team_members.team_id
        JOIN public.users su ON su.user_id = public.team_members.student_id
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(t.is_demo, false)
          AND COALESCE(ctx.is_demo, false) = COALESCE(su.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        JOIN public.teams t ON t.team_id = public.team_members.team_id
        JOIN public.users su ON su.user_id = public.team_members.student_id
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(t.is_demo, false)
          AND COALESCE(ctx.is_demo, false) = COALESCE(su.is_demo, false)
    )
);

ALTER TABLE public.posters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Isolate demo and real scope posters" ON public.posters;
CREATE POLICY "Isolate demo and real scope posters"
ON public.posters AS RESTRICTIVE FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.posters.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.posters.is_demo, false)
    )
);

ALTER TABLE public.poster_achievements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Isolate demo and real scope poster_achievements" ON public.poster_achievements;
CREATE POLICY "Isolate demo and real scope poster_achievements"
ON public.poster_achievements AS RESTRICTIVE FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        JOIN public.posters p ON p.poster_id = public.poster_achievements.poster_id
        JOIN public.achievements a ON a.achievement_id = public.poster_achievements.achievement_id
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(p.is_demo, false)
          AND COALESCE(ctx.is_demo, false) = COALESCE(a.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        JOIN public.posters p ON p.poster_id = public.poster_achievements.poster_id
        JOIN public.achievements a ON a.achievement_id = public.poster_achievements.achievement_id
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(p.is_demo, false)
          AND COALESCE(ctx.is_demo, false) = COALESCE(a.is_demo, false)
    )
);

ALTER TABLE public.poster_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Isolate demo and real scope poster_templates" ON public.poster_templates;
CREATE POLICY "Isolate demo and real scope poster_templates"
ON public.poster_templates AS RESTRICTIVE FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.poster_templates.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.poster_templates.is_demo, false)
    )
);

ALTER TABLE public.report_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Isolate demo and real scope report_log" ON public.report_log;
CREATE POLICY "Isolate demo and real scope report_log"
ON public.report_log AS RESTRICTIVE FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.report_log.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(public.report_log.is_demo, false)
    )
);

ALTER TABLE public.verification ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Isolate demo and real scope verification" ON public.verification;
CREATE POLICY "Isolate demo and real scope verification"
ON public.verification AS RESTRICTIVE FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        JOIN public.achievements a ON a.achievement_id = public.verification.achievement_id
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(a.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        JOIN public.achievements a ON a.achievement_id = public.verification.achievement_id
        JOIN public.users vu ON vu.user_id = public.verification.verified_by
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Coordinator', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(a.is_demo, false)
          AND COALESCE(ctx.is_demo, false) = COALESCE(vu.is_demo, false)
    )
);

ALTER TABLE public.coordinator_category_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Isolate demo and real scope coordinator_assignments" ON public.coordinator_category_assignments;
CREATE POLICY "Isolate demo and real scope coordinator_assignments"
ON public.coordinator_category_assignments AS RESTRICTIVE FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        JOIN public.users cu ON cu.user_id = public.coordinator_category_assignments.coordinator_id
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin')
          AND COALESCE(ctx.is_demo, false) = COALESCE(cu.is_demo, false)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        JOIN public.users cu ON cu.user_id = public.coordinator_category_assignments.coordinator_id
        LEFT JOIN public.users ab ON ab.user_id = public.coordinator_category_assignments.assigned_by
        WHERE COALESCE(ctx.is_active, false) = true
          AND ctx.role = 'Admin'
          AND COALESCE(ctx.is_demo, false) = COALESCE(cu.is_demo, false)
          AND (
              public.coordinator_category_assignments.assigned_by IS NULL
              OR COALESCE(ctx.is_demo, false) = COALESCE(ab.is_demo, false)
          )
    )
);

-- -----------------------------------------------------------------------------
-- 5. UPDATE STORAGE AUTHORIZATION HELPER FUNCTIONS VIA `CREATE OR REPLACE`
--    Strictly enforces `is_demo` separation AND supports `'HOD'` / `'Hod'`
--    without executing DDL on `storage.objects`.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_upload_certificate(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_calling_auth_id UUID;
    v_user_id INTEGER;
    v_role TEXT;
    v_is_active BOOLEAN;
    v_is_demo BOOLEAN;
BEGIN
    IF NOT public.is_valid_storage_object_path(p_object_name) THEN
        RETURN false;
    END IF;

    v_calling_auth_id := auth.uid();
    IF v_calling_auth_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT u.user_id, u.role, u.is_active, COALESCE(u.is_demo, false)
    INTO v_user_id, v_role, v_is_active, v_is_demo
    FROM public.users u
    WHERE u.auth_id = v_calling_auth_id;

    IF v_user_id IS NULL OR NOT COALESCE(v_is_active, false) THEN
        RETURN false;
    END IF;

    IF v_role = 'Admin' THEN
        IF p_object_name LIKE 'students/%/%' OR p_object_name LIKE 'event-photos/%/%' THEN
            RETURN EXISTS (
                SELECT 1
                FROM public.users target_u
                WHERE target_u.user_id::text = split_part(p_object_name, '/', 2)
                  AND COALESCE(target_u.is_demo, false) = v_is_demo
            );
        END IF;
        RETURN NOT v_is_demo;
    END IF;

    IF v_role = 'Student' THEN
        RETURN (
            (
                p_object_name LIKE 'students/' || v_user_id::text || '/%'
                AND length(p_object_name) > length('students/' || v_user_id::text || '/')
                AND position('/' in substring(p_object_name FROM length('students/' || v_user_id::text || '/') + 1)) = 0
            )
            OR (
                p_object_name LIKE 'event-photos/' || v_user_id::text || '/%'
                AND length(p_object_name) > length('event-photos/' || v_user_id::text || '/')
                AND position('/' in substring(p_object_name FROM length('event-photos/' || v_user_id::text || '/') + 1)) = 0
            )
        );
    END IF;

    RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_read_certificate(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_calling_auth_id UUID;
    v_user_id INTEGER;
    v_role TEXT;
    v_dept_id INTEGER;
    v_is_active BOOLEAN;
    v_is_demo BOOLEAN;
BEGIN
    IF NOT public.is_valid_storage_object_path(p_object_name) THEN
        RETURN false;
    END IF;

    v_calling_auth_id := auth.uid();
    IF v_calling_auth_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT u.user_id, u.role, u.dept_id, u.is_active, COALESCE(u.is_demo, false)
    INTO v_user_id, v_role, v_dept_id, v_is_active, v_is_demo
    FROM public.users u
    WHERE u.auth_id = v_calling_auth_id;

    IF v_user_id IS NULL OR NOT COALESCE(v_is_active, false) THEN
        RETURN false;
    END IF;

    IF v_role = 'Admin' THEN
        IF p_object_name LIKE 'students/%/%' OR p_object_name LIKE 'event-photos/%/%' THEN
            RETURN EXISTS (
                SELECT 1
                FROM public.users target_u
                WHERE target_u.user_id::text = split_part(p_object_name, '/', 2)
                  AND COALESCE(target_u.is_demo, false) = v_is_demo
            );
        END IF;

        RETURN EXISTS (
            SELECT 1
            FROM public.achievements a
            WHERE COALESCE(a.is_demo, false) = v_is_demo
              AND (
                  a.certificate_file_id = 'sb:certificates/' || p_object_name OR
                  a.stage_photo_file_id = 'sb:certificates/' || p_object_name OR
                  right(split_part(COALESCE(a.certificate_file_id, ''), '?', 1), length('/certificates/' || p_object_name)) = '/certificates/' || p_object_name OR
                  right(split_part(COALESCE(a.stage_photo_file_id, ''), '?', 1), length('/certificates/' || p_object_name)) = '/certificates/' || p_object_name
              )
        );
    END IF;

    IF v_role = 'Coordinator' THEN
        RETURN EXISTS (
            SELECT 1
            FROM public.coordinator_category_assignments cca
            JOIN public.achievements a ON a.category_id = cca.category_id
            JOIN public.users owner_u ON owner_u.user_id = a.student_id
            WHERE cca.coordinator_id = v_user_id
              AND COALESCE(a.is_demo, false) = v_is_demo
              AND COALESCE(owner_u.is_demo, false) = v_is_demo
              AND (
                  a.certificate_file_id = 'sb:certificates/' || p_object_name OR
                  a.stage_photo_file_id = 'sb:certificates/' || p_object_name OR
                  right(split_part(COALESCE(a.certificate_file_id, ''), '?', 1), length('/certificates/' || p_object_name)) = '/certificates/' || p_object_name OR
                  right(split_part(COALESCE(a.stage_photo_file_id, ''), '?', 1), length('/certificates/' || p_object_name)) = '/certificates/' || p_object_name
              )
        );
    END IF;

    IF v_role IN ('Hod', 'HOD') THEN
        IF v_dept_id IS NULL THEN
            RETURN false;
        END IF;

        RETURN EXISTS (
            SELECT 1
            FROM public.achievements a
            JOIN public.users owner_u ON owner_u.user_id = a.student_id
            WHERE owner_u.dept_id = v_dept_id
              AND COALESCE(a.is_demo, false) = v_is_demo
              AND COALESCE(owner_u.is_demo, false) = v_is_demo
              AND (
                  a.certificate_file_id = 'sb:certificates/' || p_object_name OR
                  a.stage_photo_file_id = 'sb:certificates/' || p_object_name OR
                  right(split_part(COALESCE(a.certificate_file_id, ''), '?', 1), length('/certificates/' || p_object_name)) = '/certificates/' || p_object_name OR
                  right(split_part(COALESCE(a.stage_photo_file_id, ''), '?', 1), length('/certificates/' || p_object_name)) = '/certificates/' || p_object_name
              )
        );
    END IF;

    IF v_role = 'Student' THEN
        RETURN (
            (
                p_object_name LIKE 'students/' || v_user_id::text || '/%'
                AND length(p_object_name) > length('students/' || v_user_id::text || '/')
                AND position('/' in substring(p_object_name FROM length('students/' || v_user_id::text || '/') + 1)) = 0
            )
            OR (
                p_object_name LIKE 'event-photos/' || v_user_id::text || '/%'
                AND length(p_object_name) > length('event-photos/' || v_user_id::text || '/')
                AND position('/' in substring(p_object_name FROM length('event-photos/' || v_user_id::text || '/') + 1)) = 0
            )
        );
    END IF;

    RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_write_profile_photo(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_calling_auth_id UUID;
    v_user_id INTEGER;
    v_role TEXT;
    v_is_active BOOLEAN;
    v_is_demo BOOLEAN;
BEGIN
    IF NOT public.is_valid_storage_object_path(p_object_name) THEN
        RETURN false;
    END IF;

    v_calling_auth_id := auth.uid();
    IF v_calling_auth_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT u.user_id, u.role, u.is_active, COALESCE(u.is_demo, false)
    INTO v_user_id, v_role, v_is_active, v_is_demo
    FROM public.users u
    WHERE u.auth_id = v_calling_auth_id;

    IF v_user_id IS NULL OR NOT COALESCE(v_is_active, false) THEN
        RETURN false;
    END IF;

    IF v_role = 'Admin' THEN
        IF p_object_name LIKE 'students/profile\_%\_%' ESCAPE '\' THEN
            RETURN EXISTS (
                SELECT 1
                FROM public.users target_u
                WHERE target_u.user_id::text = split_part(p_object_name, '_', 2)
                  AND COALESCE(target_u.is_demo, false) = v_is_demo
            );
        END IF;
        RETURN NOT v_is_demo;
    END IF;

    IF v_role = 'Student' THEN
        RETURN (
            p_object_name LIKE 'students/profile_' || v_user_id::text || '_%'
            AND length(p_object_name) > length('students/profile_' || v_user_id::text || '_')
            AND position('/' in substring(p_object_name FROM length('students/profile_' || v_user_id::text || '_') + 1)) = 0
        );
    END IF;

    RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_upload_profile_photo(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN public.can_write_profile_photo(p_object_name);
END;
$$;

CREATE OR REPLACE FUNCTION public.can_read_profile_photo(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_calling_auth_id UUID;
    v_user_id INTEGER;
    v_role TEXT;
    v_is_active BOOLEAN;
    v_is_demo BOOLEAN;
BEGIN
    IF NOT public.is_valid_storage_object_path(p_object_name) THEN
        RETURN false;
    END IF;

    v_calling_auth_id := auth.uid();
    IF v_calling_auth_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT u.user_id, u.role, u.is_active, COALESCE(u.is_demo, false)
    INTO v_user_id, v_role, v_is_active, v_is_demo
    FROM public.users u
    WHERE u.auth_id = v_calling_auth_id;

    IF v_user_id IS NULL OR NOT COALESCE(v_is_active, false) THEN
        RETURN false;
    END IF;

    IF v_role NOT IN ('Student', 'Coordinator', 'Hod', 'HOD', 'Admin') THEN
        RETURN false;
    END IF;

    IF p_object_name LIKE 'students/profile\_%\_%' ESCAPE '\' THEN
        RETURN EXISTS (
            SELECT 1
            FROM public.users target_u
            WHERE target_u.user_id::text = split_part(p_object_name, '_', 2)
              AND COALESCE(target_u.is_demo, false) = v_is_demo
        );
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.users target_u
        WHERE COALESCE(target_u.is_demo, false) = v_is_demo
          AND (
              target_u.photo_file_id = 'sb:profile-photos/' || p_object_name OR
              right(split_part(COALESCE(target_u.photo_file_id, ''), '?', 1), length('/profile-photos/' || p_object_name)) = '/profile-photos/' || p_object_name
          )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.can_access_poster(p_action TEXT, p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_calling_auth_id UUID;
    v_user_id INTEGER;
    v_role TEXT;
    v_dept_id INTEGER;
    v_is_active BOOLEAN;
    v_is_demo BOOLEAN;
    v_has_coord_assignment BOOLEAN;
BEGIN
    IF p_action NOT IN ('INSERT', 'UPDATE_OLD', 'UPDATE_NEW', 'DELETE', 'SELECT') THEN
        RETURN false;
    END IF;

    IF NOT public.is_valid_storage_object_path(p_object_name) THEN
        RETURN false;
    END IF;

    v_calling_auth_id := auth.uid();
    IF v_calling_auth_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT u.user_id, u.role, u.dept_id, u.is_active, COALESCE(u.is_demo, false)
    INTO v_user_id, v_role, v_dept_id, v_is_active, v_is_demo
    FROM public.users u
    WHERE u.auth_id = v_calling_auth_id;

    IF v_user_id IS NULL OR NOT COALESCE(v_is_active, false) THEN
        RETURN false;
    END IF;

    IF v_role = 'Admin' THEN
        RETURN EXISTS (
            SELECT 1
            FROM public.posters p
            WHERE COALESCE(p.is_demo, false) = v_is_demo
              AND (
                  p.poster_file_id = 'sb:posters/' || p_object_name OR
                  right(split_part(COALESCE(p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name OR
                  (
                      p_action IN ('INSERT', 'UPDATE_NEW')
                      AND p_object_name LIKE 'posters/POSTER_' || p.poster_id::text || '_%'
                      AND length(p_object_name) > length('posters/POSTER_' || p.poster_id::text || '_')
                      AND position('/' in substring(p_object_name FROM length('posters/') + 1)) = 0
                  )
              )
        );
    END IF;

    IF p_action IN ('INSERT', 'UPDATE_OLD', 'UPDATE_NEW', 'DELETE') THEN
        IF v_role <> 'Coordinator' THEN
            RETURN false;
        END IF;

        v_has_coord_assignment := EXISTS (
            SELECT 1 FROM public.coordinator_category_assignments cca
            WHERE cca.coordinator_id = v_user_id
        );
        IF NOT v_has_coord_assignment THEN
            RETURN false;
        END IF;

        IF p_action = 'INSERT' THEN
            RETURN EXISTS (
                SELECT 1
                FROM public.posters p
                WHERE COALESCE(p.is_demo, false) = v_is_demo
                  AND p_object_name LIKE 'posters/POSTER_' || p.poster_id::text || '_%'
                  AND length(p_object_name) > length('posters/POSTER_' || p.poster_id::text || '_')
                  AND position('/' in substring(p_object_name FROM length('posters/') + 1)) = 0
                  AND (
                      EXISTS (
                          SELECT 1
                          FROM public.coordinator_category_assignments cca
                          JOIN public.achievements a ON a.category_id = cca.category_id
                          WHERE cca.coordinator_id = v_user_id
                            AND COALESCE(a.is_demo, false) = v_is_demo
                            AND (
                                a.achievement_id = p.achievement_id OR
                                EXISTS (
                                    SELECT 1 FROM public.poster_achievements pa
                                    WHERE pa.poster_id = p.poster_id
                                      AND pa.achievement_id = a.achievement_id
                                )
                            )
                      )
                      OR (
                          p.achievement_id IS NULL
                          AND p.generated_by = v_user_id
                          AND NOT EXISTS (
                              SELECT 1 FROM public.poster_achievements pa
                              WHERE pa.poster_id = p.poster_id
                          )
                      )
                  )
                  AND NOT EXISTS (
                      SELECT 1 FROM public.posters other_p
                      WHERE other_p.poster_id <> p.poster_id
                        AND (
                            other_p.poster_file_id = 'sb:posters/' || p_object_name OR
                            right(split_part(COALESCE(other_p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name
                        )
                  )
            );
        END IF;

        IF p_action = 'UPDATE_NEW' THEN
            RETURN EXISTS (
                SELECT 1
                FROM public.posters p
                WHERE COALESCE(p.is_demo, false) = v_is_demo
                  AND (
                      p.poster_file_id = 'sb:posters/' || p_object_name OR
                      right(split_part(COALESCE(p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name OR
                      (
                          p_object_name LIKE 'posters/POSTER_' || p.poster_id::text || '_%'
                          AND length(p_object_name) > length('posters/POSTER_' || p.poster_id::text || '_')
                          AND position('/' in substring(p_object_name FROM length('posters/') + 1)) = 0
                      )
                  )
                  AND (
                      EXISTS (
                          SELECT 1
                          FROM public.coordinator_category_assignments cca
                          JOIN public.achievements a ON a.category_id = cca.category_id
                          WHERE cca.coordinator_id = v_user_id
                            AND COALESCE(a.is_demo, false) = v_is_demo
                            AND (
                                a.achievement_id = p.achievement_id OR
                                EXISTS (
                                    SELECT 1 FROM public.poster_achievements pa
                                    WHERE pa.poster_id = p.poster_id
                                      AND pa.achievement_id = a.achievement_id
                                )
                            )
                      )
                      OR (
                          p.achievement_id IS NULL
                          AND p.generated_by = v_user_id
                          AND NOT EXISTS (
                              SELECT 1 FROM public.poster_achievements pa
                              WHERE pa.poster_id = p.poster_id
                          )
                      )
                  )
                  AND NOT EXISTS (
                      SELECT 1 FROM public.posters other_p
                      WHERE other_p.poster_id <> p.poster_id
                        AND (
                            other_p.poster_file_id = 'sb:posters/' || p_object_name OR
                            right(split_part(COALESCE(other_p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name OR
                            p_object_name LIKE 'posters/POSTER_' || other_p.poster_id::text || '_%'
                        )
                  )
            );
        END IF;

        RETURN EXISTS (
            SELECT 1
            FROM public.posters p
            WHERE COALESCE(p.is_demo, false) = v_is_demo
              AND (
                  p.poster_file_id = 'sb:posters/' || p_object_name OR
                  right(split_part(COALESCE(p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name
              )
              AND (
                  EXISTS (
                      SELECT 1
                      FROM public.coordinator_category_assignments cca
                      JOIN public.achievements a ON a.category_id = cca.category_id
                      WHERE cca.coordinator_id = v_user_id
                        AND COALESCE(a.is_demo, false) = v_is_demo
                        AND (
                            a.achievement_id = p.achievement_id OR
                            EXISTS (
                                SELECT 1 FROM public.poster_achievements pa
                                WHERE pa.poster_id = p.poster_id
                                  AND pa.achievement_id = a.achievement_id
                            )
                        )
                  )
                  OR (
                      p.achievement_id IS NULL
                      AND p.generated_by = v_user_id
                      AND NOT EXISTS (
                          SELECT 1 FROM public.poster_achievements pa
                          WHERE pa.poster_id = p.poster_id
                      )
                  )
              )
        );
    END IF;

    IF v_role = 'Coordinator' THEN
        v_has_coord_assignment := EXISTS (
            SELECT 1 FROM public.coordinator_category_assignments cca
            WHERE cca.coordinator_id = v_user_id
        );
        IF NOT v_has_coord_assignment THEN
            RETURN false;
        END IF;

        RETURN EXISTS (
            SELECT 1
            FROM public.posters p
            WHERE COALESCE(p.is_demo, false) = v_is_demo
              AND (
                  p.poster_file_id = 'sb:posters/' || p_object_name OR
                  right(split_part(COALESCE(p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name
              )
              AND (
                  EXISTS (
                      SELECT 1
                      FROM public.coordinator_category_assignments cca
                      JOIN public.achievements a ON a.category_id = cca.category_id
                      WHERE cca.coordinator_id = v_user_id
                        AND COALESCE(a.is_demo, false) = v_is_demo
                        AND (
                            a.achievement_id = p.achievement_id OR
                            EXISTS (
                                SELECT 1 FROM public.poster_achievements pa
                                WHERE pa.poster_id = p.poster_id
                                  AND pa.achievement_id = a.achievement_id
                            )
                        )
                  )
                  OR (
                      p.achievement_id IS NULL
                      AND p.generated_by = v_user_id
                      AND NOT EXISTS (
                          SELECT 1 FROM public.poster_achievements pa
                          WHERE pa.poster_id = p.poster_id
                      )
                  )
              )
        );
    END IF;

    IF v_role IN ('Hod', 'HOD') THEN
        IF v_dept_id IS NULL THEN
            RETURN false;
        END IF;

        RETURN EXISTS (
            SELECT 1
            FROM public.posters p
            JOIN public.achievements a ON (
                a.achievement_id = p.achievement_id OR
                EXISTS (
                    SELECT 1 FROM public.poster_achievements pa
                    WHERE pa.poster_id = p.poster_id
                      AND pa.achievement_id = a.achievement_id
                )
            )
            JOIN public.users owner_u ON owner_u.user_id = a.student_id
            WHERE p.is_published = true
              AND owner_u.dept_id = v_dept_id
              AND COALESCE(p.is_demo, false) = v_is_demo
              AND COALESCE(a.is_demo, false) = v_is_demo
              AND COALESCE(owner_u.is_demo, false) = v_is_demo
              AND (
                  p.poster_file_id = 'sb:posters/' || p_object_name OR
                  right(split_part(COALESCE(p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name
              )
        );
    END IF;

    IF v_role = 'Student' THEN
        RETURN EXISTS (
            SELECT 1
            FROM public.users u
            JOIN public.posters p ON (
                p.poster_file_id = 'sb:posters/' || p_object_name OR
                right(split_part(COALESCE(p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name
            )
            JOIN public.achievements a ON (
                a.achievement_id = p.achievement_id OR
                EXISTS (
                    SELECT 1 FROM public.poster_achievements pa
                    WHERE pa.poster_id = p.poster_id
                      AND pa.achievement_id = a.achievement_id
                )
            )
            WHERE u.auth_id = v_calling_auth_id
              AND u.is_active = true
              AND u.role = 'Student'
              AND p.is_published = true
              AND a.student_id = u.user_id
              AND a.status = 'Verified'
              AND COALESCE(p.is_demo, false) = COALESCE(u.is_demo, false)
              AND COALESCE(a.is_demo, false) = COALESCE(u.is_demo, false)
        );
    END IF;

    RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_upload_certificate(TEXT) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.can_upload_certificate(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_read_certificate(TEXT) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.can_read_certificate(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_write_profile_photo(TEXT) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.can_write_profile_photo(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_upload_profile_photo(TEXT) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.can_upload_profile_photo(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_read_profile_photo(TEXT) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.can_read_profile_photo(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_access_poster(TEXT, TEXT) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.can_access_poster(TEXT, TEXT) TO authenticated;

-- Verify SECURITY DEFINER helper function owners hold SELECT + RLS-bypass privileges
DO $$
DECLARE
    v_spec RECORD;
    v_tbl TEXT;
    v_tbl_oid OID;
    v_tbl_owner OID;
    v_rls_enabled BOOLEAN;
    v_rls_forced BOOLEAN;
    v_owner_oid OID;
    v_owner_name NAME;
    v_can_bypass BOOLEAN;
BEGIN
    FOR v_spec IN
        SELECT fn_sig::regprocedure AS fn_proc, tbls
        FROM (
            VALUES
                ('public.get_current_users_rls_context()', ARRAY['users']),
                ('public.can_upload_certificate(TEXT)', ARRAY['users']),
                ('public.can_read_certificate(TEXT)', ARRAY['users', 'coordinator_category_assignments', 'achievements']),
                ('public.can_write_profile_photo(TEXT)', ARRAY['users']),
                ('public.can_upload_profile_photo(TEXT)', ARRAY['users']),
                ('public.can_read_profile_photo(TEXT)', ARRAY['users']),
                ('public.can_access_poster(TEXT, TEXT)', ARRAY['users', 'coordinator_category_assignments', 'achievements', 'posters', 'poster_achievements'])
        ) AS specs(fn_sig, tbls)
    LOOP
        SELECT p.proowner, r.rolname, (r.rolsuper OR r.rolbypassrls)
        INTO v_owner_oid, v_owner_name, v_can_bypass
        FROM pg_proc p
        JOIN pg_roles r ON r.oid = p.proowner
        WHERE p.oid = v_spec.fn_proc;

        FOREACH v_tbl IN ARRAY v_spec.tbls
        LOOP
            SELECT c.oid, c.relowner, c.relrowsecurity, c.relforcerowsecurity
            INTO v_tbl_oid, v_tbl_owner, v_rls_enabled, v_rls_forced
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relname = v_tbl;

            IF v_tbl_oid IS NULL THEN
                RAISE EXCEPTION 'Migration 010 aborted: required table public.% referenced by % does not exist (transaction rolled back).',
                    v_tbl, v_spec.fn_proc::text;
            END IF;

            IF NOT has_table_privilege(v_owner_oid, v_tbl_oid, 'SELECT') THEN
                RAISE EXCEPTION 'Migration 010 aborted: owner "%" of % lacks SELECT privilege on public.% (transaction rolled back).',
                    v_owner_name, v_spec.fn_proc::text, v_tbl;
            END IF;

            IF COALESCE(v_rls_enabled, false)
               AND NOT COALESCE(v_can_bypass, false)
               AND (
                   COALESCE(v_rls_forced, false)
                   OR NOT (v_tbl_owner = v_owner_oid OR pg_has_role(v_owner_oid, v_tbl_owner, 'USAGE'))
               )
            THEN
                RAISE EXCEPTION 'Migration 010 aborted: owner "%" of % cannot bypass RLS on public.% (transaction rolled back).',
                    v_owner_name, v_spec.fn_proc::text, v_tbl;
            END IF;
        END LOOP;
    END LOOP;
END;
$$;

COMMIT;

-- =============================================================================
-- PRE-MIGRATION BASELINE QUERIES (READ-ONLY — RUN BEFORE MIGRATION 009)
-- NOTE: Do NOT reference `is_demo` before Migration 009 has been executed.
--
-- B1) Baseline user counts, roles, and existing DEMO_ display names:
--     SELECT role, COUNT(*) AS row_count,
--            COUNT(*) FILTER (WHERE name ~ '^DEMO_+') AS demo_prefixed_names
--     FROM public.users
--     GROUP BY role
--     ORDER BY role;
--
-- B2) Baseline genuine institutional accounts (confirm untouched after migration):
--     SELECT user_id, usn_or_emp_id, name, role, dept_id, is_active
--     FROM public.users
--     WHERE user_id <= 25
--     ORDER BY user_id;
--
-- B3) Baseline achievements total, DEMO_ titles, and A012 / A053 NULL years:
--     SELECT COUNT(*) AS total_achievements,
--            COUNT(*) FILTER (WHERE title ~ '^DEMO_+') AS demo_prefixed_titles
--     FROM public.achievements;
--
--     SELECT achievement_id, legacy_achievement_id, title, achievement_year
--     FROM public.achievements
--     WHERE legacy_achievement_id IN ('A012', 'A053');
--
-- B4) Baseline public RLS policies & existing dependencies on helper context:
--     SELECT tablename, policyname, permissive, cmd
--     FROM pg_policies
--     WHERE schemaname = 'public'
--     ORDER BY tablename, policyname;
--
--     SELECT pol.polname, c.relname
--     FROM pg_depend d
--     JOIN pg_policy pol ON pol.oid = d.objid AND d.classid = 'pg_policy'::regclass
--     JOIN pg_class c ON c.oid = pol.polrelid
--     WHERE d.refobjid = to_regprocedure('public.get_current_users_rls_context()');
--
-- =============================================================================
-- POST-MIGRATION VERIFICATION QUERIES (READ-ONLY — RUN AFTER 009 AND 010 COMMIT)
--
-- P1) Verify users split (`is_demo`) and that ONLY Students lost `DEMO_` prefix:
--     SELECT is_demo, role, COUNT(*) AS row_count,
--            COUNT(*) FILTER (WHERE name ~ '^DEMO_+') AS demo_prefixed_names
--     FROM public.users
--     GROUP BY is_demo, role
--     ORDER BY is_demo, role;
--
-- P2) Verify genuine institutional accounts are untouched and `is_demo = false`:
--     SELECT user_id, usn_or_emp_id, name, role, dept_id, is_active, is_demo
--     FROM public.users
--     WHERE user_id <= 25
--     ORDER BY user_id;
--
-- P3) Verify achievements split (`is_demo`) and A012 / A053 preserved cleanly:
--     SELECT is_demo, COUNT(*) AS achievements_count,
--            COUNT(*) FILTER (WHERE title ~ '^DEMO_+') AS demo_prefixed_titles
--     FROM public.achievements
--     GROUP BY is_demo
--     ORDER BY is_demo;
--
--     SELECT achievement_id, legacy_achievement_id, title, achievement_year, is_demo
--     FROM public.achievements
--     WHERE legacy_achievement_id IN ('A012', 'A053');
--
-- P4) Verify recreated policies & all AS RESTRICTIVE isolation guards in public:
--     SELECT tablename, policyname, permissive, cmd
--     FROM pg_policies
--     WHERE schemaname = 'public'
--     ORDER BY tablename, policyname;
-- =============================================================================

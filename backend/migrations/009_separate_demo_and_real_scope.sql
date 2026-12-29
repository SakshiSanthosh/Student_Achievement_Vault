-- =============================================================================
-- Migration 009: Strict Demo vs Real Institutional Data Separation
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public schema)
-- Prerequisites: Migrations 001, 004, 006, 007, 008.
-- Safety Guarantees:
--   - Transactional (BEGIN; ... COMMIT;) and idempotent.
--   - Preserves ALL genuine student, staff, and achievement records untouched.
--   - Does NOT delete, truncate, or drop any table or user record.
--   - Does NOT disable or weaken Row Level Security.
--   - Replaces DEMO_ display prefixes ONLY on verified demo records (is_demo = true)
--     while maintaining reliable boolean demo classification (`is_demo`) in the DB.
--   - Protects `public.users.is_demo` against non-Admin updates via trigger.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ADD RELIABLE INTERNAL `is_demo` CLASSIFICATION ACROSS DOMAIN TABLES
-- -----------------------------------------------------------------------------
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.achievements
    ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.teams
    ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.posters
    ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.poster_templates
    ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.report_log
    ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
    IF to_regclass('public.participations') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.participations ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false';
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_users_is_demo ON public.users (is_demo, role, dept_id);
CREATE INDEX IF NOT EXISTS idx_achievements_is_demo ON public.achievements (is_demo, category_id, status, achievement_year);
CREATE INDEX IF NOT EXISTS idx_posters_is_demo ON public.posters (is_demo, is_published);
CREATE INDEX IF NOT EXISTS idx_poster_templates_is_demo ON public.poster_templates (is_demo, is_active);
CREATE INDEX IF NOT EXISTS idx_report_log_is_demo ON public.report_log (is_demo, generated_by);

DO $$
BEGIN
    IF to_regclass('public.participations') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_participations_is_demo ON public.participations (is_demo, student_id)';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. BACKFILL `is_demo = true` FOR EXISTING DEMO RECORDS ONLY
--    Identified by immutable structural demo USN/Emp ID codes & FK ownership,
--    never affecting any genuine institutional student or staff row.
-- -----------------------------------------------------------------------------
UPDATE public.users
SET is_demo = true
WHERE usn_or_emp_id ~* '^(4MW99DM[0-9]{3}|DEMO-[A-Z]+-[0-9]+|SMV(CRD|HOD|ADM)9[0-9]+)$'
  AND is_demo IS DISTINCT FROM true;

UPDATE public.achievements
SET is_demo = true
WHERE student_id IN (SELECT user_id FROM public.users WHERE is_demo = true)
  AND is_demo IS DISTINCT FROM true;

UPDATE public.teams
SET is_demo = true
WHERE created_by IN (SELECT user_id FROM public.users WHERE is_demo = true)
  AND is_demo IS DISTINCT FROM true;

UPDATE public.posters
SET is_demo = true
WHERE (
    generated_by IN (SELECT user_id FROM public.users WHERE is_demo = true)
    OR achievement_id IN (SELECT achievement_id FROM public.achievements WHERE is_demo = true)
    OR poster_id IN (
        SELECT pa.poster_id
        FROM public.poster_achievements pa
        JOIN public.achievements a ON a.achievement_id = pa.achievement_id
        WHERE a.is_demo = true
    )
)
  AND is_demo IS DISTINCT FROM true;

UPDATE public.poster_templates
SET is_demo = true
WHERE (
    created_by IN (SELECT user_id FROM public.users WHERE is_demo = true)
    OR template_name ~ '^DEMO_'
    OR (layout_config ->> 'subHeaderText') ILIKE '%(DEMO)%'
)
  AND is_demo IS DISTINCT FROM true;

UPDATE public.report_log
SET is_demo = true
WHERE (
    generated_by IN (SELECT user_id FROM public.users WHERE is_demo = true)
    OR (filters_used ? 'demo_tag')
)
  AND is_demo IS DISTINCT FROM true;

DO $$
BEGIN
    IF to_regclass('public.participations') IS NOT NULL THEN
        EXECUTE $sql$
            UPDATE public.participations
            SET is_demo = true
            WHERE student_id IN (SELECT user_id FROM public.users WHERE is_demo = true)
              AND is_demo IS DISTINCT FROM true
        $sql$;
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. REPLACE ALL VISIBLE `DEMO_` / `DEMO-` / `(DEMO)` MARKERS (ONLY is_demo = true)
--    Replaces student & staff display names, demo employee IDs, achievement titles,
--    team names, participations, poster templates, and poster edit_data while
--    preserving internal `is_demo = true` classification and genuine records.
-- -----------------------------------------------------------------------------
UPDATE public.users
SET name = CASE upper(trim(usn_or_emp_id))
        WHEN '4MW99DM001'  THEN 'Aarav Kini'
        WHEN '4MW99DM002'  THEN 'Diya Shetty'
        WHEN '4MW99DM003'  THEN 'Kiran Nayak'
        WHEN '4MW99DM004'  THEN 'Meera Prabhu'
        WHEN '4MW99DM005'  THEN 'Rohan Pai'
        WHEN '4MW99DM099'  THEN 'Vikram Hegde'
        WHEN 'DEMO-CRD-01' THEN 'Raghavendra Bhat'
        WHEN 'SMVCRD91'    THEN 'Raghavendra Bhat'
        WHEN 'DEMO-CRD-02' THEN 'Anitha Kamath'
        WHEN 'SMVCRD92'    THEN 'Anitha Kamath'
        WHEN 'DEMO-HOD-01' THEN 'Dr. Prashanth Shenoy'
        WHEN 'SMVHOD91'    THEN 'Dr. Prashanth Shenoy'
        WHEN 'DEMO-ADM-01' THEN 'Nithin Pai'
        WHEN 'SMVADM91'    THEN 'Nithin Pai'
        ELSE regexp_replace(name, '^DEMO_+', '', 'i')
    END,
    usn_or_emp_id = CASE upper(trim(usn_or_emp_id))
        WHEN 'DEMO-CRD-01' THEN 'SMVCRD91'
        WHEN 'DEMO-CRD-02' THEN 'SMVCRD92'
        WHEN 'DEMO-HOD-01' THEN 'SMVHOD91'
        WHEN 'DEMO-ADM-01' THEN 'SMVADM91'
        ELSE usn_or_emp_id
    END
WHERE is_demo = true
  AND (name ~* '^DEMO_+' OR usn_or_emp_id ~* '^DEMO-');

UPDATE public.achievements
SET title = regexp_replace(title, '^DEMO_+', '', 'i')
WHERE is_demo = true
  AND title ~* '^DEMO_+';

UPDATE public.teams
SET team_name = regexp_replace(team_name, '^DEMO_+', '', 'i')
WHERE is_demo = true
  AND team_name ~* '^DEMO_+';

UPDATE public.poster_templates
SET template_name = regexp_replace(template_name, '^DEMO_+', '', 'i'),
    layout_config = jsonb_set(
        jsonb_set(
            COALESCE(layout_config, '{}'::jsonb),
            '{_is_demo}',
            'true'::jsonb,
            true
        ),
        '{subHeaderText}',
        to_jsonb(
            trim(regexp_replace(COALESCE(layout_config ->> 'subHeaderText', 'SMVITM, BANTAKAL'), '\s*\(DEMO\)\s*', ' ', 'gi'))
        ),
        true
    )
WHERE is_demo = true;

DO $$
BEGIN
    IF to_regclass('public.posters') IS NOT NULL THEN
        UPDATE public.posters
        SET edit_data = jsonb_strip_nulls(
            jsonb_set(
                jsonb_set(
                    jsonb_set(
                        jsonb_set(
                            COALESCE(edit_data, '{}'::jsonb),
                            '{_is_demo}',
                            'true'::jsonb,
                            true
                        ),
                        '{title}',
                        CASE WHEN edit_data ? 'title'
                             THEN to_jsonb(regexp_replace(edit_data ->> 'title', '^DEMO_+', '', 'i'))
                             ELSE 'null'::jsonb
                        END,
                        true
                    ),
                    '{studentName}',
                    CASE WHEN edit_data ? 'studentName'
                         THEN to_jsonb(regexp_replace(edit_data ->> 'studentName', '^DEMO_+', '', 'i'))
                         ELSE 'null'::jsonb
                    END,
                    true
                ),
                '{subHeaderText}',
                CASE WHEN edit_data ? 'subHeaderText'
                     THEN to_jsonb(trim(regexp_replace(edit_data ->> 'subHeaderText', '\s*\(DEMO\)\s*', ' ', 'gi')))
                     ELSE 'null'::jsonb
                END,
                true
            )
        )
        WHERE is_demo = true
          AND edit_data IS NOT NULL;
    END IF;
END;
$$;

DO $$
BEGIN
    IF to_regclass('public.participations') IS NOT NULL THEN
        EXECUTE $sql$
            UPDATE public.participations
            SET event_name = regexp_replace(event_name, '^DEMO_+', '', 'i'),
                team_name = CASE
                    WHEN team_name IS NOT NULL AND team_name ~* '^DEMO_+'
                    THEN regexp_replace(team_name, '^DEMO_+', '', 'i')
                    ELSE team_name
                END
            WHERE is_demo = true
              AND (event_name ~* '^DEMO_+' OR COALESCE(team_name, '') ~* '^DEMO_+')
        $sql$;
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. PROTECT `public.users.is_demo` AGAINST PRIVILEGE ESCALATION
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

COMMIT;

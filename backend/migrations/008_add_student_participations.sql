-- =============================================================================
-- Migration 008: Add Dedicated Student Participations Table (No Verification)
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public schema)
-- Design Notes:
--   - Separate from public.achievements so participation records NEVER enter
--     Coordinator verification queues, HOD/Admin verification workflows, or
--     official prize posters.
--   - Preserves ALL existing tables, records, achievements, teams, and users.
--   - Reuses existing private Storage bucket path certificates/students/<user_id>/...
--     from Migration 005 — ZERO Storage or RLS changes required on storage.objects.
--   - Transactional (BEGIN; ... COMMIT;) and idempotent.
-- =============================================================================

BEGIN;

DO $$
BEGIN
    IF to_regprocedure('public.get_current_users_rls_context()') IS NULL THEN
        RAISE EXCEPTION 'Prerequisite missing: public.get_current_users_rls_context() was not found. Apply Migration 006 or 007 before running Migration 008.';
    END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.participations (
    participation_id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES public.categories(category_id),
    event_name TEXT NOT NULL,
    organizer_name TEXT NOT NULL,
    event_date DATE NOT NULL,
    level TEXT NOT NULL DEFAULT 'College' CHECK (level IN ('College', 'State', 'National', 'International')),
    participation_type TEXT NOT NULL DEFAULT 'Individual' CHECK (participation_type IN ('Individual', 'Team')),
    team_name TEXT,
    team_id INTEGER REFERENCES public.teams(team_id) ON DELETE SET NULL,
    place TEXT,
    description TEXT,
    certificate_file_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_participations_student_date
    ON public.participations (student_id, event_date DESC);

CREATE INDEX IF NOT EXISTS idx_participations_category_date
    ON public.participations (category_id, event_date DESC);

CREATE OR REPLACE FUNCTION public.set_participations_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_participations_updated_at ON public.participations;
CREATE TRIGGER trg_set_participations_updated_at
    BEFORE UPDATE ON public.participations
    FOR EACH ROW
    EXECUTE FUNCTION public.set_participations_updated_at();

ALTER TABLE public.participations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students can manage own participations" ON public.participations;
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
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.get_current_users_rls_context() ctx
        WHERE ctx.user_id = participations.student_id
          AND ctx.role = 'Student'
          AND COALESCE(ctx.is_active, false) = true
    )
);

DROP POLICY IF EXISTS "Admins can manage participations" ON public.participations;
CREATE POLICY "Admins can manage participations"
ON public.participations FOR ALL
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

REVOKE ALL ON TABLE public.participations FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.participations TO authenticated;

REVOKE ALL ON SEQUENCE public.participations_participation_id_seq FROM PUBLIC, anon;
GRANT USAGE, SELECT ON SEQUENCE public.participations_participation_id_seq TO authenticated;

COMMIT;

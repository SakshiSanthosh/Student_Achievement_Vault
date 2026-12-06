-- =============================================================================
-- Migration 002: Add Partial Unique Index for Duplicate Achievement Prevention
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL 15+ (public schema)
-- =============================================================================
-- PRE-FLIGHT DIAGNOSTIC (Run manually before creating the unique index):
-- Live data contains legacy pending duplicates with achievement_date IS NULL
-- (including groups 7/16, 21/24/44, 22/26, 20/27). Inspect and manually triage
-- any active duplicate rows first before running CREATE UNIQUE INDEX:
--
--   SELECT student_id, lower(trim(title)) AS normalized_title,
--          achievement_date,
--          array_agg(achievement_id ORDER BY achievement_id) AS duplicate_ids,
--          count(*) AS duplicate_count
--   FROM public.achievements
--   WHERE status <> 'Rejected' AND team_id IS NULL
--   GROUP BY 1, 2, 3
--   HAVING count(*) > 1;
-- =============================================================================

-- Drop older nullable index definition if present
DROP INDEX IF EXISTS public.idx_achievements_unique_individual_submission;

-- Enforce uniqueness cleanly even when achievement_date IS NULL using native
-- PostgreSQL 15+ NULLS NOT DISTINCT (zero artificial sentinel-date collision).
-- Rejected achievements remain excluded so students can resubmit.
CREATE UNIQUE INDEX idx_achievements_unique_individual_submission
ON public.achievements (
    lower(trim(title)),
    achievement_date,
    student_id
)
NULLS NOT DISTINCT
WHERE status <> 'Rejected' AND team_id IS NULL;

COMMENT ON INDEX public.idx_achievements_unique_individual_submission IS
'Prevents duplicate individual achievement submissions by the same student using NULLS NOT DISTINCT (handles NULL dates without sentinel collisions).';

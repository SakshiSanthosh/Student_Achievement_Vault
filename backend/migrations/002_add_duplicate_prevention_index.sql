-- =============================================================================
-- Migration 002: Add Partial Unique Index for Duplicate Achievement Prevention
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public schema)
-- =============================================================================

-- Create a unique constraint index on individual student achievements
-- to guarantee that the same student cannot concurrently insert duplicate
-- submissions with the exact same normalized title on the exact same date.
-- Rejected achievements are excluded so students can resubmit if needed.
CREATE UNIQUE INDEX IF NOT EXISTS idx_achievements_unique_individual_submission
ON public.achievements (lower(trim(title)), achievement_date, student_id)
WHERE status <> 'Rejected' AND team_id IS NULL;

COMMENT ON INDEX public.idx_achievements_unique_individual_submission IS
'Prevents duplicate concurrent individual achievement submissions by the same student on the same date.';

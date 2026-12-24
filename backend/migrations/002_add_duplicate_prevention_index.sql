-- =============================================================================
-- Migration 002: Safe Non-Unique Duplicate Lookup Index
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public schema)
-- Dependency Order: Independent (must not modify existing achievements)
-- =============================================================================
-- DESIGN & DATA PRESERVATION NOTE:
-- Live public.achievements contains legacy Pending duplicate groups (IDs 7/16,
-- 21/24/44, 22/26, 20/27) with achievement_date IS NULL that must be preserved
-- intact without deleting, rejecting, merging, or altering existing rows.
--
-- Creating a database-level UNIQUE INDEX directly on existing rows would fail
-- on those legacy duplicates. Therefore, this migration creates a safe
-- NON-UNIQUE partial index to accelerate duplicate-lookup queries, while all
-- new duplicate submissions and resubmissions are strictly blocked at the
-- application validation layer (achievementService & db.findPotentialDuplicateAchievements).
-- =============================================================================

-- Clean up any previously proposed unique index definitions safely
DROP INDEX IF EXISTS public.idx_achievements_unique_individual_submission;
DROP INDEX IF EXISTS public.idx_achievements_duplicate_lookup;

-- Safe non-unique partial index for fast normalized duplicate lookups
CREATE INDEX idx_achievements_duplicate_lookup
ON public.achievements (
    lower(trim(title)),
    achievement_date,
    student_id
)
WHERE status <> 'Rejected';

COMMENT ON INDEX public.idx_achievements_duplicate_lookup IS
'Non-unique partial index supporting fast duplicate-lookup queries without modifying legacy records; new duplicate prevention is enforced by application-level validation.';

-- =============================================================================
-- Migration 005: Consolidated Storage Helpers & Strict RLS Policies
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public functions + storage.objects policies)
-- Prerequisite: Migrations 001, 002, 004 already applied on live Supabase.
-- Execution Requirements:
--   - Must be executed by a role owning the referenced public tables (without
--     FORCE ROW LEVEL SECURITY) or having BYPASSRLS (e.g. postgres in Supabase
--     SQL Editor), verified in-transaction before COMMIT.
--   - Does NOT run ALTER TABLE storage.objects ... (avoids non-owner errors).
--   - Uses CREATE OR REPLACE FUNCTION (no DROP FUNCTION IF EXISTS) so existing
--     dependent storage policies remain intact during repeat runs.
--   - Explicitly drops legacy/manual broad policies (1sk75qe_*, 6j30sc_0, yndkpx_0)
--     and prior 003/005 policy names so permissive OR policies cannot remain.
--   - Keeps all storage buckets private (zero anon / public access).
--   - Wrapped in BEGIN; ... COMMIT; for atomic, idempotent replacement.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. CREATE OR REPLACE HARDENED HELPER FUNCTIONS (NO DROP FUNCTION STATEMENTS)
-- -----------------------------------------------------------------------------

-- 1a. Shared path traversal & formatting guard helper (pure immutable validation)
CREATE OR REPLACE FUNCTION public.is_valid_storage_object_path(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_object_name IS NULL OR length(trim(p_object_name)) = 0 THEN
        RETURN false;
    END IF;
    IF left(p_object_name, 1) = '/' OR position('..' in p_object_name) > 0 OR position('\' in p_object_name) > 0 THEN
        RETURN false;
    END IF;
    -- Reject ASCII control characters (0x01-0x1F and 0x7F); PostgreSQL TEXT cannot store NUL (0x00)
    IF p_object_name ~ ('[' || chr(1) || '-' || chr(31) || chr(127) || ']') THEN
        RETURN false;
    END IF;
    RETURN true;
END;
$$;

-- 1b. Certificates upload authorization (Student own folder; separate Admin rule; Coordinator/Hod/Faculty denied)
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
BEGIN
    IF NOT public.is_valid_storage_object_path(p_object_name) THEN
        RETURN false;
    END IF;

    v_calling_auth_id := auth.uid();
    IF v_calling_auth_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT u.user_id, u.role, u.is_active
    INTO v_user_id, v_role, v_is_active
    FROM public.users u
    WHERE u.auth_id = v_calling_auth_id;

    IF v_user_id IS NULL OR NOT COALESCE(v_is_active, false) THEN
        RETURN false;
    END IF;

    IF v_role = 'Admin' THEN
        RETURN true;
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

-- 1c. Certificates & event-photos read authorization
--     - Admin: full access
--     - Coordinator: assigned category(ies) only
--     - Hod: same assigned dept_id only (NULL dept_id denied)
--     - Student: strictly own folder only (no team-member read exception)
--     - Faculty and all other roles: denied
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
BEGIN
    IF NOT public.is_valid_storage_object_path(p_object_name) THEN
        RETURN false;
    END IF;

    v_calling_auth_id := auth.uid();
    IF v_calling_auth_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT u.user_id, u.role, u.dept_id, u.is_active
    INTO v_user_id, v_role, v_dept_id, v_is_active
    FROM public.users u
    WHERE u.auth_id = v_calling_auth_id;

    IF v_user_id IS NULL OR NOT COALESCE(v_is_active, false) THEN
        RETURN false;
    END IF;

    IF v_role = 'Admin' THEN
        RETURN true;
    END IF;

    IF v_role = 'Coordinator' THEN
        RETURN EXISTS (
            SELECT 1
            FROM public.coordinator_category_assignments cca
            JOIN public.achievements a ON a.category_id = cca.category_id
            WHERE cca.coordinator_id = v_user_id
              AND (
                  a.certificate_file_id = 'sb:certificates/' || p_object_name OR
                  a.stage_photo_file_id = 'sb:certificates/' || p_object_name OR
                  right(split_part(COALESCE(a.certificate_file_id, ''), '?', 1), length('/certificates/' || p_object_name)) = '/certificates/' || p_object_name OR
                  right(split_part(COALESCE(a.stage_photo_file_id, ''), '?', 1), length('/certificates/' || p_object_name)) = '/certificates/' || p_object_name
              )
        );
    END IF;

    IF v_role = 'Hod' THEN
        IF v_dept_id IS NULL THEN
            RETURN false;
        END IF;

        RETURN EXISTS (
            SELECT 1
            FROM public.achievements a
            JOIN public.users owner_u ON owner_u.user_id = a.student_id
            WHERE owner_u.dept_id = v_dept_id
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

-- 1d. Profile photo upload / update authorization
--     - Student: upload/update strictly own profile photo path only
--     - Admin: separate administrative management access
--     - Coordinator, Hod, Faculty and all other roles: denied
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
BEGIN
    IF NOT public.is_valid_storage_object_path(p_object_name) THEN
        RETURN false;
    END IF;

    v_calling_auth_id := auth.uid();
    IF v_calling_auth_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT u.user_id, u.role, u.is_active
    INTO v_user_id, v_role, v_is_active
    FROM public.users u
    WHERE u.auth_id = v_calling_auth_id;

    IF v_user_id IS NULL OR NOT COALESCE(v_is_active, false) THEN
        RETURN false;
    END IF;

    -- Separate Admin management branch (does not rely on Student path rule)
    IF v_role = 'Admin' THEN
        RETURN true;
    END IF;

    -- Strictly Student-only own profile photo upload/update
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

-- 1e. Profile photo read authorization (active Student, Coordinator, Hod, Admin only; Faculty and all other roles denied)
CREATE OR REPLACE FUNCTION public.can_read_profile_photo(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_calling_auth_id UUID;
BEGIN
    IF NOT public.is_valid_storage_object_path(p_object_name) THEN
        RETURN false;
    END IF;

    v_calling_auth_id := auth.uid();
    IF v_calling_auth_id IS NULL THEN
        RETURN false;
    END IF;

    RETURN EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = v_calling_auth_id
          AND u.is_active = true
          AND u.role IN ('Student', 'Coordinator', 'Hod', 'Admin')
    );
END;
$$;

-- 1f. Consolidated poster storage authorization (INSERT, UPDATE_OLD, UPDATE_NEW, DELETE, SELECT)
--     - Admin: full access across all actions
--     - Coordinator: assigned categories or own unlinked drafts; blocks hijacking or renaming into other categories
--     - Hod: read-only (SELECT) on published posters in their assigned dept_id
--     - Student: read-only (SELECT) ONLY on published posters linked to their OWN Verified achievements
--     - Faculty and all other roles: denied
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

    SELECT u.user_id, u.role, u.dept_id, u.is_active
    INTO v_user_id, v_role, v_dept_id, v_is_active
    FROM public.users u
    WHERE u.auth_id = v_calling_auth_id;

    IF v_user_id IS NULL OR NOT COALESCE(v_is_active, false) THEN
        RETURN false;
    END IF;

    IF v_role = 'Admin' THEN
        RETURN true;
    END IF;

    -- Mutations (INSERT / UPDATE / DELETE) are restricted strictly to Admin and assigned Coordinators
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
                WHERE p_object_name LIKE 'posters/POSTER_' || p.poster_id::text || '_%'
                  AND length(p_object_name) > length('posters/POSTER_' || p.poster_id::text || '_')
                  AND position('/' in substring(p_object_name FROM length('posters/') + 1)) = 0
                  AND (
                      EXISTS (
                          SELECT 1
                          FROM public.coordinator_category_assignments cca
                          JOIN public.achievements a ON a.category_id = cca.category_id
                          WHERE cca.coordinator_id = v_user_id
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
                WHERE (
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

        -- UPDATE_OLD and DELETE: existing poster file must belong to Coordinator's assigned category or own draft
        RETURN EXISTS (
            SELECT 1
            FROM public.posters p
            WHERE (
                p.poster_file_id = 'sb:posters/' || p_object_name OR
                right(split_part(COALESCE(p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name
            )
              AND (
                  EXISTS (
                      SELECT 1
                      FROM public.coordinator_category_assignments cca
                      JOIN public.achievements a ON a.category_id = cca.category_id
                      WHERE cca.coordinator_id = v_user_id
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

    -- SELECT rules below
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
            WHERE (
                p.poster_file_id = 'sb:posters/' || p_object_name OR
                right(split_part(COALESCE(p.poster_file_id, ''), '?', 1), length('/posters/' || p_object_name)) = '/posters/' || p_object_name
            )
              AND (
                  EXISTS (
                      SELECT 1
                      FROM public.coordinator_category_assignments cca
                      JOIN public.achievements a ON a.category_id = cca.category_id
                      WHERE cca.coordinator_id = v_user_id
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

    IF v_role = 'Hod' THEN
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
        );
    END IF;

    RETURN false;
END;
$$;

-- Restrict helper execution strictly to authenticated users; explicitly revoke
-- PUBLIC, anon, and service_role so repeat CREATE OR REPLACE preserves no stale ACLs
REVOKE ALL ON FUNCTION public.is_valid_storage_object_path(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_valid_storage_object_path(TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.is_valid_storage_object_path(TEXT) FROM service_role;
GRANT EXECUTE ON FUNCTION public.is_valid_storage_object_path(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_upload_certificate(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_upload_certificate(TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.can_upload_certificate(TEXT) FROM service_role;
GRANT EXECUTE ON FUNCTION public.can_upload_certificate(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_read_certificate(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_read_certificate(TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.can_read_certificate(TEXT) FROM service_role;
GRANT EXECUTE ON FUNCTION public.can_read_certificate(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_write_profile_photo(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_write_profile_photo(TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.can_write_profile_photo(TEXT) FROM service_role;
GRANT EXECUTE ON FUNCTION public.can_write_profile_photo(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_read_profile_photo(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_read_profile_photo(TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.can_read_profile_photo(TEXT) FROM service_role;
GRANT EXECUTE ON FUNCTION public.can_read_profile_photo(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.can_access_poster(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_access_poster(TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.can_access_poster(TEXT, TEXT) FROM service_role;
GRANT EXECUTE ON FUNCTION public.can_access_poster(TEXT, TEXT) TO authenticated;

-- Verify each SECURITY DEFINER function owner has SELECT privilege and RLS-bypass
-- capability (BYPASSRLS/superuser or owning the table without FORCE ROW LEVEL SECURITY)
-- specifically on the public tables queried by that function.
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
                ('public.can_upload_certificate(TEXT)', ARRAY['users']),
                ('public.can_read_certificate(TEXT)', ARRAY['users', 'coordinator_category_assignments', 'achievements']),
                ('public.can_write_profile_photo(TEXT)', ARRAY['users']),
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
                RAISE EXCEPTION 'Migration 005 aborted: required table public.% referenced by % does not exist (transaction rolled back).',
                    v_tbl, v_spec.fn_proc::text;
            END IF;

            IF NOT has_table_privilege(v_owner_oid, v_tbl_oid, 'SELECT') THEN
                RAISE EXCEPTION 'Migration 005 aborted: owner "%" of % lacks SELECT privilege on public.% (transaction rolled back).',
                    v_owner_name, v_spec.fn_proc::text, v_tbl;
            END IF;

            IF COALESCE(v_rls_enabled, false)
               AND NOT COALESCE(v_can_bypass, false)
               AND (
                   COALESCE(v_rls_forced, false)
                   OR NOT (v_tbl_owner = v_owner_oid OR pg_has_role(v_owner_oid, v_tbl_owner, 'USAGE'))
               )
            THEN
                RAISE EXCEPTION 'Migration 005 aborted: owner "%" of % cannot bypass RLS on public.% (requires BYPASSRLS or table ownership without FORCE ROW LEVEL SECURITY; transaction rolled back).',
                    v_owner_name, v_spec.fn_proc::text, v_tbl;
            END IF;
        END LOOP;
    END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- 2. DROP LEGACY, MANUAL, AND PRIOR 003/005 STORAGE POLICIES ON storage.objects
-- -----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Staff can manage posters 1sk75qe_0" ON storage.objects;
DROP POLICY IF EXISTS "Staff can manage posters 1sk75qe_1" ON storage.objects;
DROP POLICY IF EXISTS "Staff can manage posters 1sk75qe_2" ON storage.objects;
DROP POLICY IF EXISTS "Staff can manage posters 1sk75qe_3" ON storage.objects;
DROP POLICY IF EXISTS "Staff can update posters 1sk75qe_0" ON storage.objects;
DROP POLICY IF EXISTS "Staff can update posters 1sk75qe_1" ON storage.objects;

DROP POLICY IF EXISTS "Authorized users can read certificates 6j30sc_0" ON storage.objects;
DROP POLICY IF EXISTS "Students can upload certificates 6j30sc_0" ON storage.objects;
DROP POLICY IF EXISTS "Active users can view profile photos 1sk75qe_0" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload own profile photos yndkpx_0" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own profile photos yndkpx_0" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own profile photos yndkpx_1" ON storage.objects;

DROP POLICY IF EXISTS "Students can upload certificates" ON storage.objects;
DROP POLICY IF EXISTS "Authorized users can read certificates" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own profile photo" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own profile photo" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read profile photos" ON storage.objects;
DROP POLICY IF EXISTS "Coordinators and Admins can upload posters" ON storage.objects;
DROP POLICY IF EXISTS "Coordinators and Admins can update posters" ON storage.objects;
DROP POLICY IF EXISTS "Coordinators and Admins can delete posters" ON storage.objects;
DROP POLICY IF EXISTS "Public read for published posters" ON storage.objects;
DROP POLICY IF EXISTS "Authorized users can read posters" ON storage.objects;

-- -----------------------------------------------------------------------------
-- 3. BUCKET: certificates (Private)
-- Allowed: JPG, PNG, WEBP, PDF up to 10 MB backend limit (5 MB frontend UI)
-- -----------------------------------------------------------------------------

CREATE POLICY "Students can upload certificates"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'certificates'
    AND public.can_upload_certificate(storage.objects.name)
);

CREATE POLICY "Authorized users can read certificates"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'certificates'
    AND public.can_read_certificate(storage.objects.name)
);

-- -----------------------------------------------------------------------------
-- 4. BUCKET: profile-photos (Private; accessed via signed URLs)
-- Allowed: JPG, PNG, WEBP up to 10 MB backend limit (5 MB frontend UI)
-- -----------------------------------------------------------------------------

CREATE POLICY "Users can upload their own profile photo"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'profile-photos'
    AND public.can_write_profile_photo(storage.objects.name)
);

CREATE POLICY "Users can update their own profile photo"
ON storage.objects FOR UPDATE
TO authenticated
USING (
    bucket_id = 'profile-photos'
    AND public.can_write_profile_photo(storage.objects.name)
)
WITH CHECK (
    bucket_id = 'profile-photos'
    AND public.can_write_profile_photo(storage.objects.name)
);

CREATE POLICY "Authenticated users can read profile photos"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'profile-photos'
    AND public.can_read_profile_photo(storage.objects.name)
);

-- -----------------------------------------------------------------------------
-- 5. BUCKET: posters (Private; NO public / anon access)
-- Allowed: PNG, JPG, WEBP, PDF up to 10 MB backend limit
-- -----------------------------------------------------------------------------

CREATE POLICY "Coordinators and Admins can upload posters"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'posters'
    AND public.can_access_poster('INSERT', storage.objects.name)
);

CREATE POLICY "Coordinators and Admins can update posters"
ON storage.objects FOR UPDATE
TO authenticated
USING (
    bucket_id = 'posters'
    AND public.can_access_poster('UPDATE_OLD', storage.objects.name)
)
WITH CHECK (
    bucket_id = 'posters'
    AND public.can_access_poster('UPDATE_NEW', storage.objects.name)
);

CREATE POLICY "Coordinators and Admins can delete posters"
ON storage.objects FOR DELETE
TO authenticated
USING (
    bucket_id = 'posters'
    AND public.can_access_poster('DELETE', storage.objects.name)
);

CREATE POLICY "Authorized users can read posters"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'posters'
    AND public.can_access_poster('SELECT', storage.objects.name)
);

COMMIT;

BEGIN;-- =============================================================================
-- Migration 003: Storage Bucket RLS Policies for Supabase Storage
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (storage schema)
-- Dependency Order: Requires Migration 004 (posters.is_published) -> run 001 -> 004 -> 003
-- =============================================================================

-- Ensure RLS is active on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. BUCKET: certificates (Private)
-- Allowed: PDF, JPG, PNG up to 10 MB
-- - Students upload only under students/<user_id>/ or event-photos/<user_id>/
-- - Students read ONLY their own private certificate/event-photo files
--   (no team-member exception: team leaders/members cannot read teammate private files)
-- - Admin: full read access
-- - Coordinator: read only for achievements within assigned category(ies)
-- - Hod / Faculty: read only for achievements belonging to their assigned dept_id
-- - Note: Always qualify storage.objects.name explicitly so public.users.name never shadows it.
-- -----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Students can upload certificates" ON storage.objects;
CREATE POLICY "Students can upload certificates"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'certificates' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.is_active = true
          AND (
              u.role = 'Admin' OR (
                  u.role = 'Student' AND (
                      storage.objects.name LIKE 'students/' || u.user_id::text || '/%' OR
                      storage.objects.name LIKE 'event-photos/' || u.user_id::text || '/%'
                  )
              )
          )
    )
);

DROP POLICY IF EXISTS "Authorized users can read certificates" ON storage.objects;
CREATE POLICY "Authorized users can read certificates"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'certificates' AND (
        -- Admin: unrestricted read within certificates bucket
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_id = auth.uid()
              AND u.is_active = true
              AND u.role = 'Admin'
        )
        -- Coordinator: strictly scoped to assigned categories
        OR EXISTS (
            SELECT 1
            FROM public.users u
            JOIN public.coordinator_category_assignments cca ON cca.coordinator_id = u.user_id
            JOIN public.achievements a ON a.category_id = cca.category_id
            WHERE u.auth_id = auth.uid()
              AND u.is_active = true
              AND u.role = 'Coordinator'
              AND (
                  a.certificate_file_id = 'sb:certificates/' || storage.objects.name OR
                  a.stage_photo_file_id = 'sb:certificates/' || storage.objects.name OR
                  right(split_part(COALESCE(a.certificate_file_id, ''), '?', 1), length('/certificates/' || storage.objects.name)) = '/certificates/' || storage.objects.name OR
                  right(split_part(COALESCE(a.stage_photo_file_id, ''), '?', 1), length('/certificates/' || storage.objects.name)) = '/certificates/' || storage.objects.name
              )
        )
        -- Hod and Faculty: strictly scoped to their assigned dept_id
        OR EXISTS (
            SELECT 1
            FROM public.users u
            JOIN public.achievements a ON (
                a.certificate_file_id = 'sb:certificates/' || storage.objects.name OR
                a.stage_photo_file_id = 'sb:certificates/' || storage.objects.name OR
                right(split_part(COALESCE(a.certificate_file_id, ''), '?', 1), length('/certificates/' || storage.objects.name)) = '/certificates/' || storage.objects.name OR
                right(split_part(COALESCE(a.stage_photo_file_id, ''), '?', 1), length('/certificates/' || storage.objects.name)) = '/certificates/' || storage.objects.name
            )
            JOIN public.users owner_u ON owner_u.user_id = a.student_id
            WHERE u.auth_id = auth.uid()
              AND u.is_active = true
              AND u.role IN ('Hod', 'Faculty')
              AND u.dept_id IS NOT NULL
              AND owner_u.dept_id = u.dept_id
        )
        -- Student: strictly own uploaded files only (no team-member read exception)
        OR EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_id = auth.uid()
              AND u.is_active = true
              AND u.role = 'Student'
              AND (
                  storage.objects.name LIKE 'students/' || u.user_id::text || '/%' OR
                  storage.objects.name LIKE 'event-photos/' || u.user_id::text || '/%'
              )
        )
    )
);

-- -----------------------------------------------------------------------------
-- 2. BUCKET: profile-photos (Private; accessed via signed URLs)
-- Allowed: JPG, PNG, WEBP up to 5 MB
-- - Active institutional users may upload/update only their own profile photo path
-- - Active authenticated institutional users may read profile photos
-- -----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Users can upload their own profile photo" ON storage.objects;
CREATE POLICY "Users can upload their own profile photo"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'profile-photos' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.is_active = true
          AND (u.role = 'Admin' OR storage.objects.name LIKE 'students/profile_' || u.user_id::text || '_%')
    )
);

DROP POLICY IF EXISTS "Users can update their own profile photo" ON storage.objects;
CREATE POLICY "Users can update their own profile photo"
ON storage.objects FOR UPDATE
TO authenticated
USING (
    bucket_id = 'profile-photos' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.is_active = true
          AND (u.role = 'Admin' OR storage.objects.name LIKE 'students/profile_' || u.user_id::text || '_%')
    )
)
WITH CHECK (
    bucket_id = 'profile-photos' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.is_active = true
          AND (u.role = 'Admin' OR storage.objects.name LIKE 'students/profile_' || u.user_id::text || '_%')
    )
);

DROP POLICY IF EXISTS "Authenticated users can read profile photos" ON storage.objects;
CREATE POLICY "Authenticated users can read profile photos"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'profile-photos' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.is_active = true
    )
);

-- -----------------------------------------------------------------------------
-- 3. BUCKET: posters (Private; published posters readable publicly)
-- Allowed: PNG, JPG, WEBP, PDF up to 15 MB
-- - Coordinators and Admins can upload/update/delete posters
-- - Public (anon + authenticated) can read ONLY posters where is_published = true
-- -----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Coordinators and Admins can upload posters" ON storage.objects;
CREATE POLICY "Coordinators and Admins can upload posters"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'posters' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.role IN ('Coordinator', 'Admin')
          AND u.is_active = true
    )
);

DROP POLICY IF EXISTS "Coordinators and Admins can update posters" ON storage.objects;
CREATE POLICY "Coordinators and Admins can update posters"
ON storage.objects FOR UPDATE
TO authenticated
USING (
    bucket_id = 'posters' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.role IN ('Coordinator', 'Admin')
          AND u.is_active = true
    )
)
WITH CHECK (
    bucket_id = 'posters' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.role IN ('Coordinator', 'Admin')
          AND u.is_active = true
    )
);

DROP POLICY IF EXISTS "Coordinators and Admins can delete posters" ON storage.objects;
CREATE POLICY "Coordinators and Admins can delete posters"
ON storage.objects FOR DELETE
TO authenticated
USING (
    bucket_id = 'posters' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.role IN ('Coordinator', 'Admin')
          AND u.is_active = true
    )
);

DROP POLICY IF EXISTS "Public read for published posters" ON storage.objects;
CREATE POLICY "Public read for published posters"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (
    bucket_id = 'posters' AND (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_id = auth.uid()
              AND u.role IN ('Coordinator', 'Admin')
              AND u.is_active = true
        )
        OR EXISTS (
            SELECT 1 FROM public.posters p
            WHERE p.is_published = true
              AND (
                  p.poster_file_id = 'sb:posters/' || storage.objects.name OR
                  right(split_part(COALESCE(p.poster_file_id, ''), '?', 1), length('/posters/' || storage.objects.name)) = '/posters/' || storage.objects.name
              )
        )
    )
);
COMMIT;
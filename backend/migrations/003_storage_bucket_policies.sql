-- =============================================================================
-- Migration 003: Storage Bucket RLS Policies for Supabase Storage
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (storage schema)
-- =============================================================================

-- Ensure RLS is active on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. BUCKET: certificates (Private)
-- Allowed: PDF, JPG, PNG up to 10 MB
-- - Students can upload their own certificates
-- - Students can download certificates for their own achievements
-- - Staff (Faculty, Coordinator, HOD, Admin) can read/download certificates
-- -----------------------------------------------------------------------------

-- Student Upload Policy: only active Student/Admin may upload under their own user_id folder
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
                      name LIKE 'students/' || u.user_id::text || '/%' OR
                      name LIKE 'event-photos/' || u.user_id::text || '/%'
                  )
              )
          )
    )
);

-- Certificate Download Policy:
-- - Admin: all certificates
-- - Coordinator: only certificates for achievements in assigned category
-- - Hod / Faculty: only certificates for students in their assigned dept_id
-- - Student: own folder (students/<user_id>/ or event-photos/<user_id>/) OR shared team achievement
--   authored by the file's submitting owner (never another student's private solo cert)
DROP POLICY IF EXISTS "Authorized users can read certificates" ON storage.objects;
CREATE POLICY "Authorized users can read certificates"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'certificates' AND (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_id = auth.uid()
              AND u.is_active = true
              AND u.role = 'Admin'
        )
        OR EXISTS (
            SELECT 1
            FROM public.users u
            JOIN public.coordinator_category_assignments cca ON cca.coordinator_id = u.user_id
            JOIN public.achievements a ON a.category_id = cca.category_id
            WHERE u.auth_id = auth.uid()
              AND u.is_active = true
              AND u.role = 'Coordinator'
              AND (a.certificate_file_id = 'sb:certificates/' || name OR a.stage_photo_file_id = 'sb:certificates/' || name)
        )
        OR EXISTS (
            SELECT 1
            FROM public.users u
            JOIN public.achievements a ON (a.certificate_file_id = 'sb:certificates/' || name OR a.stage_photo_file_id = 'sb:certificates/' || name)
            JOIN public.users owner_u ON owner_u.user_id = a.student_id
            WHERE u.auth_id = auth.uid()
              AND u.is_active = true
              AND u.role IN ('Hod', 'Faculty')
              AND u.dept_id IS NOT NULL
              AND owner_u.dept_id = u.dept_id
        )
        OR EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_id = auth.uid()
              AND u.is_active = true
              AND (
                  name LIKE 'students/' || u.user_id::text || '/%' OR
                  name LIKE 'event-photos/' || u.user_id::text || '/%'
              )
        )
        OR EXISTS (
            SELECT 1
            FROM public.achievements a
            JOIN public.users u ON u.auth_id = auth.uid() AND u.is_active = true
            JOIN public.team_members tm ON tm.team_id = a.team_id AND tm.student_id = u.user_id
            WHERE a.team_id IS NOT NULL
              AND (a.certificate_file_id = 'sb:certificates/' || name OR a.stage_photo_file_id = 'sb:certificates/' || name)
              AND (
                  name LIKE 'students/' || a.student_id::text || '/%' OR
                  name LIKE 'event-photos/' || a.student_id::text || '/%'
              )
        )
    )
);

-- -----------------------------------------------------------------------------
-- 2. BUCKET: profile-photos (Private; accessed via signed URLs)
-- Allowed: JPG, PNG, WEBP up to 5 MB
-- - Any active institutional user can upload/update only their own profile photo path
-- - Active authenticated institutional users can view profile photos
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
          AND name LIKE 'students/profile_' || u.user_id::text || '_%'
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
          AND (u.role = 'Admin' OR name LIKE 'students/profile_' || u.user_id::text || '_%')
    )
)
WITH CHECK (
    bucket_id = 'profile-photos' AND
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_id = auth.uid()
          AND u.is_active = true
          AND (u.role = 'Admin' OR name LIKE 'students/profile_' || u.user_id::text || '_%')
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
-- 3. BUCKET: posters (Private / Public read for published posters)
-- Allowed: PNG, JPG, PDF up to 15 MB
-- - Coordinators and Admins can upload/update posters
-- - Public (anon + authenticated) can view published posters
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

-- Exact poster reference matching only (no broad substring wildcard LIKE '%' || name)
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
                  p.poster_file_id = 'sb:posters/' || name OR
                  right(split_part(p.poster_file_id, '?', 1), length('/posters/' || name)) = '/posters/' || name
              )
        )
    )
);

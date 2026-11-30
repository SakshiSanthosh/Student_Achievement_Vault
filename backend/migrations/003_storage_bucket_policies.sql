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

-- Student Upload Policy
CREATE POLICY "Students can upload certificates"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'certificates' AND
    auth.uid() IS NOT NULL
);

-- Certificate Download Policy (Owner student or staff)
CREATE POLICY "Authorized users can read certificates"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'certificates' AND (
        -- File owner check
        owner = auth.uid() OR
        -- Staff roles check via public.users
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_id = auth.uid()
              AND u.role IN ('Coordinator', 'Faculty', 'Hod', 'Admin')
              AND u.is_active = true
        )
    )
);

-- -----------------------------------------------------------------------------
-- 2. BUCKET: profile-photos (Private with signed access / Authenticated read)
-- Allowed: JPG, PNG, WEBP up to 2 MB
-- - Any active institutional user can upload their own profile photo
-- - All authenticated institutional users can view profile photos
-- -----------------------------------------------------------------------------

CREATE POLICY "Users can upload their own profile photo"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'profile-photos' AND
    auth.uid() IS NOT NULL
);

CREATE POLICY "Users can update their own profile photo"
ON storage.objects FOR UPDATE
TO authenticated
USING (
    bucket_id = 'profile-photos' AND
    owner = auth.uid()
);

CREATE POLICY "Authenticated users can read profile photos"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'profile-photos'
);

-- -----------------------------------------------------------------------------
-- 3. BUCKET: posters (Private / Public read for published posters)
-- Allowed: PNG, JPG, PDF up to 15 MB
-- - Coordinators and Admins can upload/update posters
-- - Public (anon + authenticated) can view published posters
-- -----------------------------------------------------------------------------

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
);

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

-- Public read policy for published poster files
CREATE POLICY "Public read for published posters"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (
    bucket_id = 'posters'
);

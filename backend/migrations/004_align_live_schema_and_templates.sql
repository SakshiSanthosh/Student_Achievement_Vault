-- =============================================================================
-- Migration 004: Align Live Schema Columns & Seed Default Poster Templates
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public schema)
-- =============================================================================

-- 1. Add resubmission audit tracking columns to public.achievements
ALTER TABLE public.achievements
    ADD COLUMN IF NOT EXISTS resubmission_of_id BIGINT REFERENCES public.achievements(achievement_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS resubmission_cycle INT NOT NULL DEFAULT 0;

-- 2. Add publication visibility flag to public.posters
ALTER TABLE public.posters
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;

-- 3. Ensure canonical 5 institutional categories exist without mutating existing IDs
INSERT INTO public.categories (category_id, category_name)
VALUES
    (1, 'Technical'),
    (2, 'Sports'),
    (3, 'Cultural'),
    (4, 'Academic'),
    (5, 'Other')
ON CONFLICT (category_id) DO NOTHING;

-- 4. Seed default institutional poster templates if none exist
INSERT INTO public.poster_templates (template_name, layout_config, is_active)
SELECT
    'SMVITM Classic Maroon',
    '{
        "headerText": "SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT",
        "subHeaderText": "SMVITM, BANTAKAL",
        "congratsText": "HEARTY CONGRATULATIONS",
        "photoShape": "circle",
        "primaryColor": "#8B1A3A",
        "accentColor": "#D4AF37",
        "bgColor": "#FAF5F5",
        "textColor": "#1A181B",
        "fontHeading": "Outfit",
        "_category": "Academic"
    }'::jsonb,
    true
WHERE NOT EXISTS (
    SELECT 1 FROM public.poster_templates WHERE template_name = 'SMVITM Classic Maroon'
);

INSERT INTO public.poster_templates (template_name, layout_config, is_active)
SELECT
    'SMVITM Royal Gold',
    '{
        "headerText": "SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT",
        "subHeaderText": "SMVITM, BANTAKAL • DEPARTMENT CELEBRATION",
        "congratsText": "PROUD ACHIEVEMENT",
        "photoShape": "rounded",
        "primaryColor": "#0B2545",
        "accentColor": "#D4AF37",
        "bgColor": "#FFFDF7",
        "textColor": "#0F172A",
        "fontHeading": "Outfit",
        "_category": "Technical"
    }'::jsonb,
    true
WHERE NOT EXISTS (
    SELECT 1 FROM public.poster_templates WHERE template_name = 'SMVITM Royal Gold'
);

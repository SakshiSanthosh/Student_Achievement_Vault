-- =============================================================================
-- Migration 004: Align Live Schema Columns & Seed Default Poster Templates
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public schema)
-- Dependency Order: Run 001 -> 004 -> 003 (must run before 003 for posters.is_published)
-- =============================================================================

-- Note: public.categories already contains IDs 1-5 (Technical, Sports, Cultural,
-- Academic, Other) and must remain untouched to preserve existing category IDs/names.

-- 1. Add resubmission audit tracking columns to public.achievements (INTEGER FK matching achievement_id)
ALTER TABLE public.achievements
    ADD COLUMN IF NOT EXISTS resubmission_of_id INTEGER REFERENCES public.achievements(achievement_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS resubmission_cycle INTEGER NOT NULL DEFAULT 0;

-- 2. Add publication visibility flag to public.posters
ALTER TABLE public.posters
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;

-- 3. Seed default institutional poster templates idempotently (pure ASCII text encoding)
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
        "subHeaderText": "SMVITM, BANTAKAL | DEPARTMENT CELEBRATION",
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

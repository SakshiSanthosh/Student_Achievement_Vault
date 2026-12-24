-- =============================================================================
-- Migration 001: Create Atomic decide_achievement_verification Stored Procedure
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public schema)
-- Dependency Order: 001 -> 004 -> 003 (002 is independent)
-- =============================================================================

-- Safely drop any prior signature variants so there is no ambiguous overload
DROP FUNCTION IF EXISTS public.decide_achievement_verification(BIGINT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.decide_achievement_verification(BIGINT, TEXT, TEXT, BIGINT);
DROP FUNCTION IF EXISTS public.decide_achievement_verification(INTEGER, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.decide_achievement_verification(INTEGER, TEXT, TEXT, INTEGER);

CREATE OR REPLACE FUNCTION public.decide_achievement_verification(
    p_achievement_id INTEGER,
    p_decision TEXT,
    p_remarks TEXT DEFAULT NULL,
    p_reviewer_user_id INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_calling_auth_id UUID;
    v_jwt_role TEXT;
    v_reviewer_user_id INTEGER;
    v_reviewer_role TEXT;
    v_reviewer_is_active BOOLEAN;
    v_current_status TEXT;
    v_achievement_cat_id INTEGER;
    v_sanitized_decision TEXT;
    v_sanitized_remarks TEXT;
    v_now TIMESTAMPTZ := clock_timestamp();
    v_result JSONB;
BEGIN
    -- 1. Validate Decision Input
    v_sanitized_decision := trim(p_decision);
    IF v_sanitized_decision NOT IN ('Verified', 'Rejected') THEN
        RAISE EXCEPTION 'Invalid decision "%". Allowed values are "Verified" or "Rejected".', v_sanitized_decision
            USING ERRCODE = '22023'; -- invalid_parameter_value
    END IF;

    -- 2. Validate Rejection Remarks
    v_sanitized_remarks := NULLIF(trim(p_remarks), '');
    IF v_sanitized_decision = 'Rejected' AND v_sanitized_remarks IS NULL THEN
        RAISE EXCEPTION 'Coordinator remarks are mandatory when rejecting an achievement so the student knows what to correct.'
            USING ERRCODE = '22023';
    END IF;

    -- Default remark for approved decisions if omitted
    IF v_sanitized_decision = 'Verified' AND v_sanitized_remarks IS NULL THEN
        v_sanitized_remarks := 'Approved by coordinator.';
    END IF;

    -- 3. Authenticate Caller Identity
    -- NEVER rely on current_user inside SECURITY DEFINER (it resolves to the function owner).
    v_calling_auth_id := auth.uid();
    v_jwt_role := COALESCE(
        NULLIF(current_setting('request.jwt.claim.role', true), ''),
        NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), '')
    );

    IF v_calling_auth_id IS NOT NULL THEN
        -- Always derive reviewer from public.users.auth_id; ignore p_reviewer_user_id completely
        SELECT user_id, role, is_active
        INTO v_reviewer_user_id, v_reviewer_role, v_reviewer_is_active
        FROM public.users
        WHERE auth_id = v_calling_auth_id;

        IF v_reviewer_user_id IS NULL THEN
            RAISE EXCEPTION 'Access denied: No institutional user profile is linked to this authenticated identity.'
                USING ERRCODE = '28000'; -- invalid_authorization_specification
        END IF;

        IF NOT v_reviewer_is_active THEN
            RAISE EXCEPTION 'Access denied: Your institutional account has been deactivated.'
                USING ERRCODE = '42501'; -- insufficient_privilege
        END IF;
    ELSIF v_jwt_role = 'service_role' THEN
        -- Trusted backend service-role execution where JWT claim strictly proves service_role
        IF p_reviewer_user_id IS NOT NULL THEN
            SELECT user_id, role, is_active
            INTO v_reviewer_user_id, v_reviewer_role, v_reviewer_is_active
            FROM public.users
            WHERE user_id = p_reviewer_user_id;

            IF v_reviewer_user_id IS NULL THEN
                RAISE EXCEPTION 'Access denied: Reviewer profile ID % was not found in public.users.', p_reviewer_user_id
                    USING ERRCODE = '28000';
            END IF;

            IF NOT v_reviewer_is_active THEN
                RAISE EXCEPTION 'Access denied: Reviewer account % has been deactivated.', p_reviewer_user_id
                    USING ERRCODE = '42501';
            END IF;
        ELSE
            SELECT user_id, role, is_active
            INTO v_reviewer_user_id, v_reviewer_role, v_reviewer_is_active
            FROM public.users
            WHERE role = 'Admin' AND is_active = true
            ORDER BY user_id ASC
            LIMIT 1;

            IF v_reviewer_user_id IS NULL THEN
                RAISE EXCEPTION 'Configuration required: Pass p_reviewer_user_id or provision an active Admin user in public.users.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    ELSE
        RAISE EXCEPTION 'Authentication required: Missing valid user session or service_role JWT claim.'
            USING ERRCODE = '28000';
    END IF;

    -- 4. Authorize Role Permissions
    -- Only Coordinators and Administrators are authorized to verify achievements
    IF v_reviewer_role NOT IN ('Coordinator', 'Admin') THEN
        RAISE EXCEPTION 'Access denied: Role "%" is not authorized to verify or reject achievements.', v_reviewer_role
            USING ERRCODE = '42501';
    END IF;

    -- 5. Lock Target Achievement Row (prevents race conditions & double-decisions)
    SELECT status, category_id
    INTO v_current_status, v_achievement_cat_id
    FROM public.achievements
    WHERE achievement_id = p_achievement_id
    FOR UPDATE;

    IF v_current_status IS NULL THEN
        RAISE EXCEPTION 'Achievement with ID % was not found.', p_achievement_id
            USING ERRCODE = 'P0002'; -- no_data_found
    END IF;

    -- 6. Enforce State Machine Transitions (only Pending records can be verified/rejected)
    IF v_current_status <> 'Pending' THEN
        RAISE EXCEPTION 'Cannot record decision: Achievement % is already "%". Only "Pending" records can be evaluated.',
            p_achievement_id, v_current_status
            USING ERRCODE = '25006'; -- conflict / already evaluated
    END IF;

    -- 7. Enforce Coordinator Category Assignment Scoping (supports multiple category assignments)
    IF v_reviewer_role = 'Coordinator' THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.coordinator_category_assignments cca
            WHERE cca.coordinator_id = v_reviewer_user_id
        ) THEN
            RAISE EXCEPTION 'Access denied: No achievement category is currently assigned to you. Contact an Administrator.'
                USING ERRCODE = '42501';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM public.coordinator_category_assignments cca
            WHERE cca.coordinator_id = v_reviewer_user_id
              AND cca.category_id = v_achievement_cat_id
        ) THEN
            RAISE EXCEPTION 'Access denied: You are not assigned to category % for this achievement.',
                v_achievement_cat_id
                USING ERRCODE = '42501';
        END IF;
    END IF;

    -- 8. Atomic Mutation: Insert Verification Record & Update Achievement
    INSERT INTO public.verification (
        achievement_id,
        verified_by,
        decision,
        remarks,
        verified_at
    ) VALUES (
        p_achievement_id,
        v_reviewer_user_id,
        v_sanitized_decision,
        v_sanitized_remarks,
        v_now
    );

    UPDATE public.achievements
    SET status = v_sanitized_decision,
        remarks = v_sanitized_remarks
    WHERE achievement_id = p_achievement_id;

    -- 9. Return Structured Result
    SELECT jsonb_build_object(
        'success', true,
        'achievement_id', p_achievement_id,
        'status', v_sanitized_decision,
        'verified_by', v_reviewer_user_id,
        'remarks', v_sanitized_remarks,
        'verified_at', v_now
    ) INTO v_result;

    RETURN v_result;
END;
$$;

-- Revoke default public execution rights
REVOKE ALL ON FUNCTION public.decide_achievement_verification(INTEGER, TEXT, TEXT, INTEGER) FROM PUBLIC;

-- Grant execution explicitly to authenticated clients and backend service role
GRANT EXECUTE ON FUNCTION public.decide_achievement_verification(INTEGER, TEXT, TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_achievement_verification(INTEGER, TEXT, TEXT, INTEGER) TO service_role;

COMMENT ON FUNCTION public.decide_achievement_verification(INTEGER, TEXT, TEXT, INTEGER) IS
'Atomic, row-locked achievement verification decision using JWT identity or verified service_role claim, INTEGER IDs, and multi-category Coordinator scoping.';

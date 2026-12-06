-- =============================================================================
-- Migration 001: Create Atomic decide_achievement_verification Stored Procedure
-- Student Achievement Vault (SAV), SMVITM Bantakal
-- Target: Supabase PostgreSQL (public schema)
-- =============================================================================

-- Drop legacy 3-argument signature to avoid overload ambiguity
DROP FUNCTION IF EXISTS public.decide_achievement_verification(BIGINT, TEXT, TEXT);

-- Ensure search_path is secure and function signature supports trusted service-role attribution
CREATE OR REPLACE FUNCTION public.decide_achievement_verification(
    p_achievement_id BIGINT,
    p_decision TEXT,
    p_remarks TEXT DEFAULT NULL,
    p_reviewer_user_id BIGINT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_calling_auth_id UUID;
    v_reviewer_user_id BIGINT;
    v_reviewer_role TEXT;
    v_reviewer_is_active BOOLEAN;
    v_current_status TEXT;
    v_achievement_cat_id INT;
    v_assigned_cat_id INT;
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
    v_calling_auth_id := auth.uid();

    IF v_calling_auth_id IS NOT NULL THEN
        -- Always resolve from authenticated Supabase JWT (ignore p_reviewer_user_id completely)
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
    ELSE
        -- Trusted backend service-role execution (no auth.uid())
        IF current_user IN ('postgres', 'service_role') OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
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
                    RAISE EXCEPTION 'Configuration required: Pass p_reviewer_user_id or configure an active Admin user in public.users.'
                        USING ERRCODE = '42501';
                END IF;
            END IF;
        ELSE
            RAISE EXCEPTION 'Authentication required: Missing valid session token or service role authorization.'
                USING ERRCODE = '28000';
        END IF;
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
            USING ERRCODE = '25006'; -- read_only_sql_transaction / conflict
    END IF;

    -- 7. Enforce Coordinator Category Assignment Scoping
    IF v_reviewer_role = 'Coordinator' THEN
        SELECT category_id
        INTO v_assigned_cat_id
        FROM public.coordinator_category_assignments
        WHERE coordinator_id = v_reviewer_user_id;

        IF v_assigned_cat_id IS NULL THEN
            RAISE EXCEPTION 'Access denied: No achievement category is currently assigned to you. Contact an Administrator.'
                USING ERRCODE = '42501';
        END IF;

        IF v_assigned_cat_id <> v_achievement_cat_id THEN
            RAISE EXCEPTION 'Access denied: You are assigned to category % but this achievement belongs to category %.',
                v_assigned_cat_id, v_achievement_cat_id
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
REVOKE ALL ON FUNCTION public.decide_achievement_verification(BIGINT, TEXT, TEXT, BIGINT) FROM PUBLIC;

-- Grant execution explicitly to authenticated clients and backend service role
GRANT EXECUTE ON FUNCTION public.decide_achievement_verification(BIGINT, TEXT, TEXT, BIGINT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decide_achievement_verification(BIGINT, TEXT, TEXT, BIGINT) TO service_role;

COMMENT ON FUNCTION public.decide_achievement_verification(BIGINT, TEXT, TEXT, BIGINT) IS
'Atomic, row-locked achievement verification decision enforcing JWT identity or trusted service-role reviewer attribution, roles, and category scope.';

-- Allow a verified administrator to remove another REWIND profile and queue
-- hosted Supabase Auth identity deletion atomically.
-- Extend the consolidated SELECT policy instead of adding another permissive
-- policy. PostgreSQL OR-composes permissive policies and verification rejects
-- duplicates for a table/command pair.
ALTER POLICY edge_app_user_activities_select_combined ON rewind.user_activities
  USING (
    rewind.current_user_is_admin()
    OR EXISTS (
      SELECT 1 FROM rewind.users u
      WHERE u.id = user_activities.user_id AND u.is_active
    )
    OR user_id = rewind.current_rewind_user_id()
  );

CREATE OR REPLACE FUNCTION rewind.delete_supabase_profile_by_admin(p_user_id bigint)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, rewind
AS $$
DECLARE
  v_admin_id bigint := rewind.current_rewind_user_id();
  v_target_role text;
  v_target_active boolean;
  v_target_supabase_uid text;
  v_admin_count bigint;
BEGIN
  IF NOT rewind.current_user_is_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  IF p_user_id = v_admin_id THEN
    RAISE EXCEPTION 'Administrators cannot delete their own account';
  END IF;

  -- Serialize deletions and role changes against the active administrator set.
  PERFORM id FROM rewind.users WHERE role = 'ADMIN' AND is_active ORDER BY id FOR UPDATE;
  -- Read authorization directly: current_user_is_admin() is STABLE and may
  -- retain the snapshot from before this function waited for the row locks.
  PERFORM 1 FROM rewind.users admin
  WHERE admin.id = v_admin_id
    AND admin.supabase_user_id = rewind.current_supabase_uid()
    AND admin.role = 'ADMIN' AND admin.is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  SELECT role, is_active, supabase_user_id
    INTO v_target_role, v_target_active, v_target_supabase_uid
    FROM rewind.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN FALSE; END IF;

  IF v_target_role = 'ADMIN' AND v_target_active THEN
    SELECT COUNT(*) INTO v_admin_count FROM rewind.users WHERE role = 'ADMIN' AND is_active;
    IF v_admin_count <= 1 THEN
      RAISE EXCEPTION 'At least one active administrator is required';
    END IF;
  END IF;

  INSERT INTO rewind.admin_audit_logs(admin_id, action, target_type, target_id, metadata)
  VALUES (v_admin_id, 'USER_DELETED', 'USER', p_user_id, NULL);

  IF v_target_supabase_uid IS NOT NULL THEN
    INSERT INTO rewind.supabase_identity_deletion_outbox(supabase_user_id)
    VALUES (v_target_supabase_uid)
    ON CONFLICT (supabase_user_id) DO NOTHING;
  END IF;

  DELETE FROM rewind.users WHERE id = p_user_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION rewind.delete_supabase_profile_by_admin(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rewind.delete_supabase_profile_by_admin(bigint) TO rewind_edge_app;

-- Run only after a clean disposable `supabase db reset --no-seed` replay.
-- This is one DO statement for `supabase db query`; fixtures and resulting audit
-- / outbox rows are removed before it returns.
DO $assertions$
DECLARE
  denied_self boolean := FALSE;
  denied_member boolean := FALSE;
  deleted boolean;
  function_source text;
  post_lock_source text;
  recheck_section text;
  admin_lock_position integer;
  post_lock_check_position integer;
  target_read_position integer;
BEGIN
  SELECT prosrc INTO function_source
  FROM pg_proc
  WHERE oid = 'rewind.delete_supabase_profile_by_admin(bigint)'::regprocedure;
  admin_lock_position := position('ORDER BY id FOR UPDATE;' IN function_source);
  IF admin_lock_position > 0 THEN
    post_lock_source := substring(function_source FROM admin_lock_position + length('ORDER BY id FOR UPDATE;'));
    post_lock_check_position := position('PERFORM 1 FROM rewind.users admin' IN post_lock_source);
    target_read_position := position(
      'SELECT role, is_active, supabase_user_id'
      IN post_lock_source
    );
  END IF;
  IF admin_lock_position = 0 OR post_lock_check_position = 0 OR target_read_position = 0
    OR post_lock_check_position >= target_read_position THEN
    RAISE EXCEPTION 'Admin delete must read fresh authorization after locking active administrators and before target lookup';
  END IF;
  recheck_section := substring(post_lock_source FROM post_lock_check_position FOR target_read_position - post_lock_check_position);
  IF position('admin.id = v_admin_id' IN recheck_section) = 0
    OR position('admin.supabase_user_id = rewind.current_supabase_uid()' IN recheck_section) = 0
    OR position('admin.role = ''ADMIN'' AND admin.is_active' IN recheck_section) = 0
    OR position('RAISE EXCEPTION ''Administrator access required''' IN recheck_section) = 0 THEN
    RAISE EXCEPTION 'Post-lock authorization must verify the active admin identity and deny on no match';
  END IF;

  INSERT INTO rewind.users (id, username, email, password_hash, role, supabase_user_id)
  VALUES
    (900000000001, 'verify_admin_actions', 'verify-admin-actions@example.invalid', 'fixture-only', 'ADMIN', '00000000-0000-4000-8000-000000000001'),
    (900000000002, 'verify_delete_target', 'verify-delete-target@example.invalid', 'fixture-only', 'USER', '00000000-0000-4000-8000-000000000002');

  PERFORM set_config('rewind.user_id', '900000000001', TRUE);
  PERFORM set_config('rewind.supabase_user_id', '00000000-0000-4000-8000-000000000001', TRUE);
  BEGIN
    PERFORM rewind.delete_supabase_profile_by_admin(900000000001);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Administrators cannot delete their own account' THEN RAISE; END IF;
    denied_self := TRUE;
  END;
  IF NOT denied_self THEN RAISE EXCEPTION 'Admin self-deletion was not refused'; END IF;

  PERFORM set_config('rewind.user_id', '900000000002', TRUE);
  PERFORM set_config('rewind.supabase_user_id', '00000000-0000-4000-8000-000000000002', TRUE);
  BEGIN
    PERFORM rewind.delete_supabase_profile_by_admin(900000000001);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Administrator access required' THEN RAISE; END IF;
    denied_member := TRUE;
  END;
  IF NOT denied_member THEN RAISE EXCEPTION 'Non-admin profile deletion was not refused'; END IF;

  PERFORM set_config('rewind.user_id', '900000000001', TRUE);
  PERFORM set_config('rewind.supabase_user_id', '00000000-0000-4000-8000-000000000001', TRUE);
  SELECT rewind.delete_supabase_profile_by_admin(900000000002) INTO deleted;
  IF NOT deleted THEN RAISE EXCEPTION 'Admin deletion did not return success for the target'; END IF;
  IF EXISTS (SELECT 1 FROM rewind.users WHERE id = 900000000002) THEN
    RAISE EXCEPTION 'Deleted profile still exists';
  END IF;
  IF (SELECT count(*) FROM rewind.admin_audit_logs WHERE admin_id = 900000000001 AND action = 'USER_DELETED' AND target_id = 900000000002) <> 1 THEN
    RAISE EXCEPTION 'Admin deletion audit record is missing';
  END IF;
  IF (SELECT count(*) FROM rewind.supabase_identity_deletion_outbox WHERE supabase_user_id = '00000000-0000-4000-8000-000000000002') <> 1 THEN
    RAISE EXCEPTION 'Hosted Auth cleanup was not queued';
  END IF;

  DELETE FROM rewind.admin_audit_logs WHERE admin_id = 900000000001 OR target_id = 900000000002;
  DELETE FROM rewind.supabase_identity_deletion_outbox WHERE supabase_user_id = '00000000-0000-4000-8000-000000000002';
  DELETE FROM rewind.users WHERE id = 900000000001;
END
$assertions$;

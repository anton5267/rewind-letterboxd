DO $assertions$
DECLARE
  delete_function regprocedure := 'rewind.delete_supabase_profile_by_admin(bigint)'::regprocedure;
  function_config text[];
  function_is_definer boolean;
  activity_select_policies integer;
  admin_read_predicate boolean;
  notice_kinds_constraint boolean;
BEGIN
  SELECT p.proconfig, p.prosecdef
  INTO function_config, function_is_definer
  FROM pg_proc p
  WHERE p.oid = delete_function;

  IF NOT function_is_definer OR NOT ('search_path=pg_catalog, rewind' = ANY(function_config)) THEN
    RAISE EXCEPTION 'Admin delete function must be SECURITY DEFINER with a fixed search_path';
  END IF;
  IF NOT has_function_privilege('rewind_edge_app', delete_function, 'EXECUTE')
    OR has_function_privilege('anon', delete_function, 'EXECUTE')
    OR has_function_privilege('authenticated', delete_function, 'EXECUTE') THEN
    RAISE EXCEPTION 'Admin delete function has an unexpected EXECUTE grant';
  END IF;

  SELECT count(*)::integer,
         bool_or(pg_get_expr(p.polqual, p.polrelid) LIKE '%current_user_is_admin%')
  INTO activity_select_policies, admin_read_predicate
  FROM pg_policy p
  JOIN pg_roles r ON r.oid = ANY(p.polroles)
  WHERE p.polrelid = 'rewind.user_activities'::regclass
    AND p.polcmd = 'r'
    AND p.polpermissive
    AND r.rolname = 'rewind_edge_app';

  IF activity_select_policies <> 1 OR NOT COALESCE(admin_read_predicate, FALSE) THEN
    RAISE EXCEPTION 'Admin activity reads must extend the single consolidated Edge SELECT policy';
  END IF;

  SELECT count(*) = 1
  INTO notice_kinds_constraint
  FROM pg_constraint c
  WHERE c.conrelid = 'rewind.announcement_campaigns'::regclass
    AND c.conname = 'announcement_campaigns_campaign_kind_check'
    AND pg_get_constraintdef(c.oid) LIKE '%COMPLAINT%'
    AND pg_get_constraintdef(c.oid) LIKE '%BLOCKING%';

  IF NOT COALESCE(notice_kinds_constraint, FALSE) THEN
    RAISE EXCEPTION 'Targeted notice campaign kinds are missing';
  END IF;
END
$assertions$;

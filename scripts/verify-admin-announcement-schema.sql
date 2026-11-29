DO $$
DECLARE
  campaign_rls BOOLEAN;
  campaign_policy_count INTEGER;
  campaign_columns INTEGER;
  notification_check BOOLEAN;
  campaign_fk BOOLEAN;
BEGIN
  SELECT c.relrowsecurity INTO campaign_rls
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'rewind' AND c.relname = 'announcement_campaigns';
  IF campaign_rls IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'announcement_campaigns must have RLS enabled';
  END IF;

  SELECT COUNT(*) INTO campaign_policy_count
  FROM pg_policies
  WHERE schemaname = 'rewind' AND tablename = 'announcement_campaigns'
    AND roles = ARRAY['rewind_edge_app']::name[];
  IF campaign_policy_count <> 2 THEN
    RAISE EXCEPTION 'expected 2 announcement campaign policies, found %', campaign_policy_count;
  END IF;

  SELECT COUNT(*) INTO campaign_columns
  FROM information_schema.columns
  WHERE table_schema = 'rewind' AND table_name = 'announcement_campaigns'
    AND column_name IN ('id', 'created_by', 'campaign_kind', 'idempotency_key', 'title_uk', 'body_uk', 'title_en', 'body_en', 'created_at');
  IF campaign_columns <> 9 THEN
    RAISE EXCEPTION 'announcement campaign schema is incomplete: found % of 9 required columns', campaign_columns;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'rewind' AND t.relname = 'notifications'
      AND c.conname = 'notifications_campaign_type_consistent'
      AND c.contype = 'c'
  ) INTO notification_check;
  IF notification_check IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'notification campaign/type consistency check is missing';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'rewind' AND t.relname = 'notifications'
      AND c.conname = 'notifications_campaign_id_fkey'
      AND c.contype = 'f'
  ) INTO campaign_fk;
  IF campaign_fk IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'notification campaign foreign key is missing';
  END IF;

  IF NOT has_table_privilege('rewind_edge_app', 'rewind.announcement_campaigns', 'SELECT')
      OR NOT has_table_privilege('rewind_edge_app', 'rewind.announcement_campaigns', 'INSERT') THEN
    RAISE EXCEPTION 'rewind_edge_app must select and insert campaigns';
  END IF;
  IF has_table_privilege('anon', 'rewind.announcement_campaigns', 'SELECT')
      OR has_table_privilege('anon', 'rewind.announcement_campaigns', 'INSERT')
      OR has_table_privilege('authenticated', 'rewind.announcement_campaigns', 'SELECT')
      OR has_table_privilege('authenticated', 'rewind.announcement_campaigns', 'INSERT') THEN
    RAISE EXCEPTION 'browser roles must not access announcement campaigns directly';
  END IF;
END;
$$;

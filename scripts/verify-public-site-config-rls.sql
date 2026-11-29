DO $$
DECLARE
  visible_settings INTEGER;
  visible_locale INTEGER;
  visible_journal INTEGER;
  visible_maintenance INTEGER;
  visible_site_name INTEGER;
BEGIN
  -- Keep this verifier to one statement for Supabase CLI v3 db query.
  PERFORM set_config('role', 'rewind_edge_app', TRUE);

  SELECT COUNT(*) INTO visible_settings FROM rewind.site_settings;
  SELECT COUNT(*) INTO visible_locale FROM rewind.site_settings WHERE setting_key = 'default_locale';
  SELECT COUNT(*) INTO visible_journal FROM rewind.site_settings WHERE setting_key = 'journal_enabled';
  SELECT COUNT(*) INTO visible_maintenance FROM rewind.site_settings WHERE setting_key = 'maintenance_mode';
  SELECT COUNT(*) INTO visible_site_name FROM rewind.site_settings WHERE setting_key = 'site_name';

  IF visible_settings <> 4 OR visible_locale <> 1 OR visible_journal <> 1 OR visible_maintenance <> 1 OR visible_site_name <> 1 THEN
    RAISE EXCEPTION 'public site config must expose exactly default_locale, journal_enabled, maintenance_mode, and site_name; visible %, locale %, journal %, maintenance %, site name %',
      visible_settings, visible_locale, visible_journal, visible_maintenance, visible_site_name;
  END IF;
END;
$$;

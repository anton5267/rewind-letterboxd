DO $$
DECLARE
  visible_settings INTEGER;
  visible_locale INTEGER;
  visible_journal INTEGER;
  visible_maintenance INTEGER;
  visible_site_name INTEGER;
  visible_theme_colors INTEGER;
  visible_backup_frequency INTEGER;
  visible_site_timezone INTEGER;
  visible_site_font INTEGER;
  visible_site_logo INTEGER;
  visible_private_policy_settings INTEGER;
BEGIN
  -- Keep this verifier to one statement for Supabase CLI v3 db query.
  PERFORM set_config('role', 'rewind_edge_app', TRUE);

  SELECT COUNT(*) INTO visible_settings FROM rewind.site_settings;
  SELECT COUNT(*) INTO visible_locale FROM rewind.site_settings WHERE setting_key = 'default_locale';
  SELECT COUNT(*) INTO visible_journal FROM rewind.site_settings WHERE setting_key = 'journal_enabled';
  SELECT COUNT(*) INTO visible_maintenance FROM rewind.site_settings WHERE setting_key = 'maintenance_mode';
  SELECT COUNT(*) INTO visible_site_name FROM rewind.site_settings WHERE setting_key = 'site_name';
  SELECT COUNT(*) INTO visible_theme_colors FROM rewind.site_settings WHERE setting_key = 'theme_colors';
  SELECT COUNT(*) INTO visible_backup_frequency FROM rewind.site_settings WHERE setting_key = 'backup_frequency';
  SELECT COUNT(*) INTO visible_site_timezone FROM rewind.site_settings WHERE setting_key = 'site_timezone';
  SELECT COUNT(*) INTO visible_site_font FROM rewind.site_settings WHERE setting_key = 'site_font';
  SELECT COUNT(*) INTO visible_site_logo FROM rewind.site_settings WHERE setting_key = 'site_logo_url';
  SELECT COUNT(*) INTO visible_private_policy_settings FROM rewind.site_settings
    WHERE setting_key = ANY(ARRAY['backup_frequency','publication_policy','monthly_review_limit',
      'monthly_list_limit','content_character_limit','catalog_refresh_frequency']);

  IF visible_settings <> 8 OR visible_locale <> 1 OR visible_journal <> 1 OR visible_maintenance <> 1
    OR visible_site_name <> 1 OR visible_theme_colors <> 1 OR visible_backup_frequency <> 0
    OR visible_site_timezone <> 1 OR visible_site_font <> 1 OR visible_site_logo <> 1 OR visible_private_policy_settings <> 0 THEN
    RAISE EXCEPTION 'public site config must expose exactly default_locale, journal_enabled, maintenance_mode, site_name, site_timezone, site_font, site_logo_url, and theme_colors while keeping policy settings private; visible %, locale %, journal %, maintenance %, site name %, theme colors %, backup frequency %, timezone %, font %, logo %, private policy rows %',
      visible_settings, visible_locale, visible_journal, visible_maintenance, visible_site_name, visible_theme_colors, visible_backup_frequency, visible_site_timezone, visible_site_font, visible_site_logo, visible_private_policy_settings;
  END IF;
END;
$$;

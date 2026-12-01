-- Allow administrators to update the public site logo using one bounded object.
INSERT INTO rewind.site_settings (setting_key, setting_value)
VALUES ('site_logo_url', '')
ON CONFLICT (setting_key) DO NOTHING;

DROP POLICY IF EXISTS edge_app_site_settings_read ON rewind.site_settings;
CREATE POLICY edge_app_site_settings_read ON rewind.site_settings
  FOR SELECT TO rewind_edge_app
  USING (rewind.current_user_is_admin()
    OR setting_key IN (
      'default_locale',
      'journal_enabled',
      'maintenance_mode',
      'site_name',
      'site_font',
      'site_timezone',
      'site_logo_url',
      'theme_colors'
    )
    OR ((SELECT current_setting('rewind.internal_site_policy_read', TRUE)) = 'true'
      AND setting_key IN (
        'publication_policy', 'monthly_review_limit', 'monthly_list_limit',
        'content_character_limit', 'catalog_refresh_frequency'
      )));

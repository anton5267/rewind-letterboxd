INSERT INTO rewind.site_settings (setting_key, setting_value)
VALUES (
  'theme_colors',
  '{"teal":"#5A8A90","stone":"#938D7D","amber":"#D69251","background":"#000000","surface":"#FFFFFF"}'
)
ON CONFLICT (setting_key) DO NOTHING;

DROP POLICY IF EXISTS edge_app_site_settings_read ON rewind.site_settings;
CREATE POLICY edge_app_site_settings_read ON rewind.site_settings
  FOR SELECT TO rewind_edge_app
  USING (
    rewind.current_user_is_admin()
    OR setting_key IN (
      'default_locale',
      'journal_enabled',
      'maintenance_mode',
      'site_name',
      'theme_colors'
    )
  );

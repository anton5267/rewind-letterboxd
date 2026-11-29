-- Allow the Edge app role to read only the locale used for first-visit routing.
CREATE POLICY edge_app_public_default_locale_read ON rewind.site_settings
  FOR SELECT TO rewind_edge_app
  USING (setting_key = 'default_locale');

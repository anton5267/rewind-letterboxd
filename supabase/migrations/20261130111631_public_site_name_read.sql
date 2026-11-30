-- Expose only the configured site name for browser title metadata.
CREATE POLICY edge_app_public_site_name_read ON rewind.site_settings
  FOR SELECT TO rewind_edge_app
  USING (setting_key = 'site_name');

-- Expose only the maintenance flag needed by the public app route gate.
CREATE POLICY edge_app_public_maintenance_mode_read ON rewind.site_settings
  FOR SELECT TO rewind_edge_app
  USING (setting_key = 'maintenance_mode');

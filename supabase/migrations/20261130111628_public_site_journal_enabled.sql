-- Public site config must be able to read only the journal toggle row.
CREATE POLICY edge_app_public_journal_enabled_read ON rewind.site_settings
  FOR SELECT TO rewind_edge_app
  USING (setting_key = 'journal_enabled');

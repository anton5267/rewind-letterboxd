-- Keep one permissive SELECT policy for this table while preserving the
-- admin's full access and the Edge app's narrowly scoped public settings.
DROP POLICY IF EXISTS edge_app_admin_site_settings_read ON rewind.site_settings;
DROP POLICY IF EXISTS edge_app_public_default_locale_read ON rewind.site_settings;
DROP POLICY IF EXISTS edge_app_public_journal_enabled_read ON rewind.site_settings;
DROP POLICY IF EXISTS edge_app_public_maintenance_mode_read ON rewind.site_settings;
DROP POLICY IF EXISTS edge_app_public_site_name_read ON rewind.site_settings;

CREATE POLICY edge_app_site_settings_read ON rewind.site_settings
  FOR SELECT TO rewind_edge_app
  USING (
    rewind.current_user_is_admin()
    OR setting_key IN (
      'default_locale',
      'journal_enabled',
      'maintenance_mode',
      'site_name'
    )
  );

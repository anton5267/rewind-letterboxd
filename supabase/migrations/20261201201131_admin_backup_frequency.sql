INSERT INTO rewind.site_settings (setting_key, setting_value)
VALUES ('backup_frequency', 'daily')
ON CONFLICT (setting_key) DO NOTHING;

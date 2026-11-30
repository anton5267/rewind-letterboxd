-- Give targeted moderation notices a distinct label in the recipient inbox.
ALTER TABLE rewind.announcement_campaigns
  DROP CONSTRAINT IF EXISTS announcement_campaigns_campaign_kind_check,
  ADD CONSTRAINT announcement_campaigns_campaign_kind_check
    CHECK (campaign_kind IN ('FEATURES', 'UPDATES', 'COMPLAINT', 'BLOCKING'));

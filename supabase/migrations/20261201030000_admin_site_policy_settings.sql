-- Persist the remaining Admin Site Policy controls and make pending content
-- private at the RLS boundary, even if a public query omits its filter.

INSERT INTO rewind.site_settings (setting_key, setting_value)
VALUES
  ('site_timezone', 'Europe/Kyiv'),
  ('site_font', 'sf-pro-display'),
  ('publication_policy', 'automatic'),
  ('monthly_review_limit', '999'),
  ('monthly_list_limit', '999'),
  ('content_character_limit', '999'),
  ('catalog_refresh_frequency', 'daily')
ON CONFLICT (setting_key) DO NOTHING;

-- Edge writes may read policy values only after setting this transaction-local
-- marker. This keeps private settings out of direct reader-role queries.
CREATE POLICY edge_app_internal_site_policy_read ON rewind.site_settings
  FOR SELECT TO rewind_edge_app
  USING (
    current_setting('rewind.internal_site_policy_read', TRUE) = 'true'
    AND setting_key IN (
      'publication_policy', 'monthly_review_limit', 'monthly_list_limit',
      'content_character_limit', 'catalog_refresh_frequency'
    )
  );

ALTER TABLE rewind.reviews
  ADD COLUMN publication_pending BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE rewind.comments
  ADD COLUMN publication_pending BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE rewind.lists
  ADD COLUMN publication_pending BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX reviews_publication_pending_created_idx
  ON rewind.reviews (created_at, id) WHERE publication_pending;
CREATE INDEX comments_publication_pending_created_idx
  ON rewind.comments (created_at, id) WHERE publication_pending;
CREATE INDEX lists_publication_pending_created_idx
  ON rewind.lists (created_at, id) WHERE publication_pending;

GRANT INSERT (publication_pending), UPDATE (publication_pending)
  ON rewind.reviews, rewind.comments, rewind.lists TO rewind_edge_app;

ALTER POLICY edge_app_lists_select_combined ON rewind.lists
  USING (rewind.current_user_is_admin()
    OR user_id = rewind.current_rewind_user_id()
    OR (is_public AND NOT publication_pending)
    OR (list_type IN ('WATCHED', 'WATCHLIST', 'FAVORITES') AND NOT publication_pending
      AND EXISTS (SELECT 1 FROM rewind.users u WHERE u.id = user_id AND u.is_active)
      AND (list_type <> 'WATCHLIST' OR is_public)));

ALTER POLICY edge_app_list_items_select_combined ON rewind.list_items
  USING (EXISTS (
    SELECT 1 FROM rewind.lists l WHERE l.id = list_id
      AND (rewind.current_user_is_admin()
        OR l.user_id = rewind.current_rewind_user_id()
        OR (l.is_public AND NOT l.publication_pending)
        OR (l.list_type IN ('WATCHED', 'WATCHLIST', 'FAVORITES') AND NOT l.publication_pending
          AND EXISTS (SELECT 1 FROM rewind.users owner WHERE owner.id = l.user_id AND owner.is_active)
          AND (l.list_type <> 'WATCHLIST' OR l.is_public)))
  ));

ALTER POLICY edge_app_reviews_select_combined ON rewind.reviews
  USING (rewind.current_user_is_admin()
    OR user_id = rewind.current_rewind_user_id()
    OR (NOT is_hidden AND NOT publication_pending
      AND EXISTS (SELECT 1 FROM rewind.users u WHERE u.id = user_id AND u.is_active)));
ALTER POLICY edge_app_review_likes_select_combined ON rewind.review_likes
  USING (rewind.current_user_is_admin()
    OR user_id = rewind.current_rewind_user_id()
    OR EXISTS (SELECT 1 FROM rewind.reviews r JOIN rewind.users u ON u.id = r.user_id
      WHERE r.id = review_id AND NOT r.is_hidden AND NOT r.publication_pending AND u.is_active));
ALTER POLICY edge_app_review_likes_insert ON rewind.review_likes
  WITH CHECK (user_id = rewind.current_rewind_user_id()
    AND EXISTS (SELECT 1 FROM rewind.reviews r JOIN rewind.users author ON author.id = r.user_id
      WHERE r.id = rewind.review_likes.review_id AND NOT r.is_hidden
        AND NOT r.publication_pending AND author.is_active));

CREATE OR REPLACE FUNCTION rewind.comment_target_is_visible(target_review BIGINT, target_list BIGINT)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY INVOKER
SET search_path = pg_catalog, rewind
AS $$
    SELECT CASE
        WHEN target_review IS NOT NULL AND target_list IS NULL THEN EXISTS (
            SELECT 1 FROM rewind.reviews r
            JOIN rewind.movies m ON m.id = r.movie_id AND m.is_published
            JOIN rewind.users owner ON owner.id = r.user_id AND owner.is_active
            WHERE r.id = target_review AND NOT r.is_hidden AND NOT r.publication_pending
        )
        WHEN target_list IS NOT NULL AND target_review IS NULL THEN EXISTS (
            SELECT 1 FROM rewind.lists l
            JOIN rewind.users owner ON owner.id = l.user_id AND owner.is_active
            WHERE l.id = target_list AND l.list_type = 'CUSTOM' AND l.is_public AND NOT l.publication_pending
        )
        ELSE FALSE
    END;
$$;

ALTER POLICY edge_app_comments_select_combined ON rewind.comments
  USING (rewind.current_user_is_admin()
    OR user_id = rewind.current_rewind_user_id()
    OR (NOT is_hidden AND NOT publication_pending
      AND EXISTS (SELECT 1 FROM rewind.users author WHERE author.id = rewind.comments.user_id AND author.is_active)
      AND rewind.comment_target_is_visible(review_id, list_id)));

ALTER POLICY edge_app_review_report_insert ON rewind.review_reports
  WITH CHECK (reporter_id = rewind.current_rewind_user_id()
    AND EXISTS (
      SELECT 1 FROM rewind.reviews r
      JOIN rewind.users author ON author.id = r.user_id
      JOIN rewind.movies m ON m.id = r.movie_id AND m.is_published
      WHERE r.id = review_id AND r.user_id <> rewind.current_rewind_user_id()
        AND NOT r.is_hidden AND NOT r.publication_pending AND author.is_active
    ));

ALTER POLICY edge_app_list_report_insert ON rewind.list_reports
  WITH CHECK (reporter_id = rewind.current_rewind_user_id()
    AND EXISTS (
      SELECT 1 FROM rewind.lists l
      JOIN rewind.users author ON author.id = l.user_id
      WHERE l.id = list_id AND l.user_id <> rewind.current_rewind_user_id()
        AND l.list_type = 'CUSTOM' AND l.is_public AND NOT l.publication_pending AND author.is_active
    ));

ALTER POLICY edge_app_comment_report_insert ON rewind.comment_reports
  WITH CHECK (reporter_id = rewind.current_rewind_user_id()
    AND EXISTS (
      SELECT 1 FROM rewind.comments c
      JOIN rewind.users author ON author.id = c.user_id AND author.is_active
      WHERE c.id = comment_id AND c.user_id <> rewind.current_rewind_user_id()
        AND NOT c.is_hidden AND NOT c.publication_pending
        AND rewind.comment_target_is_visible(c.review_id, c.list_id)
    ));

DROP POLICY IF EXISTS edge_app_notifications_published_review_like ON rewind.notifications;
CREATE POLICY edge_app_notifications_published_review_like
  ON rewind.notifications AS RESTRICTIVE FOR INSERT TO rewind_edge_app
  WITH CHECK (notification_type <> 'REVIEW_LIKED' OR EXISTS (
    SELECT 1 FROM rewind.reviews r JOIN rewind.users author ON author.id = r.user_id
    WHERE r.id = review_id AND r.user_id = recipient_id
      AND NOT r.is_hidden AND NOT r.publication_pending AND author.is_active
  ));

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
      'theme_colors'
    ));

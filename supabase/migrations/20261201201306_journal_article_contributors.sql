CREATE TABLE rewind.journal_article_contributors (
  article_id BIGINT NOT NULL REFERENCES rewind.journal_articles(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES rewind.users(id) ON DELETE CASCADE,
  position SMALLINT NOT NULL CHECK (position BETWEEN 0 AND 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (article_id, user_id),
  UNIQUE (article_id, position)
);

CREATE INDEX journal_article_contributors_user_idx
  ON rewind.journal_article_contributors (user_id, article_id);

ALTER TABLE rewind.journal_article_contributors ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON rewind.journal_article_contributors TO rewind_edge_app;

CREATE POLICY edge_app_journal_contributors_read
  ON rewind.journal_article_contributors FOR SELECT TO rewind_edge_app
  USING (
    EXISTS (SELECT 1 FROM rewind.journal_articles article
      WHERE article.id = article_id AND article.is_published = TRUE)
    OR rewind.current_user_is_admin()
  );

CREATE POLICY edge_app_journal_contributors_insert
  ON rewind.journal_article_contributors FOR INSERT TO rewind_edge_app
  WITH CHECK (rewind.current_user_is_admin());

CREATE POLICY edge_app_journal_contributors_update
  ON rewind.journal_article_contributors FOR UPDATE TO rewind_edge_app
  USING (rewind.current_user_is_admin())
  WITH CHECK (rewind.current_user_is_admin());

CREATE POLICY edge_app_journal_contributors_delete
  ON rewind.journal_article_contributors FOR DELETE TO rewind_edge_app
  USING (rewind.current_user_is_admin());

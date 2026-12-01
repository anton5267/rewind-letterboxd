ALTER TABLE rewind.journal_articles
  ADD COLUMN credit_line VARCHAR(180);

GRANT SELECT (credit_line), INSERT (credit_line), UPDATE (credit_line)
  ON rewind.journal_articles TO rewind_edge_app;

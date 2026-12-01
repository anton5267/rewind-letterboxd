-- Preserve the creator's requested visibility while manual approval keeps a
-- public submission non-public until an administrator publishes it.
ALTER TABLE rewind.lists
  ADD COLUMN publication_requested_public BOOLEAN NOT NULL DEFAULT FALSE;

GRANT INSERT (publication_requested_public), UPDATE (publication_requested_public)
  ON rewind.lists TO rewind_edge_app;

-- Publishing a pending list creates its public activity as the verified
-- administrator; combine this exception with owner/FOLLOW creation because
-- permissive INSERT policies are OR-composed by PostgreSQL.
DROP POLICY IF EXISTS edge_app_activity_owner_insert ON rewind.user_activities;
DROP POLICY IF EXISTS edge_app_activity_admin_publish_list ON rewind.user_activities;
CREATE POLICY edge_app_activity_owner_insert
  ON rewind.user_activities FOR INSERT TO rewind_edge_app
  WITH CHECK (
    (
      user_id = rewind.current_rewind_user_id()
      AND (
        activity_type <> 'FOLLOW'
        OR EXISTS (
          SELECT 1 FROM rewind.users target
          WHERE target.id = related_user_id AND target.is_active
        )
      )
    )
    OR (
      rewind.current_user_is_admin()
      AND activity_type = 'LIST'
      AND movie_id IS NULL
      AND related_user_id IS NULL
      AND list_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM rewind.lists l
        WHERE l.id = user_activities.list_id
          AND l.user_id = user_activities.user_id
          AND l.list_type = 'CUSTOM'
          AND l.is_public
          AND NOT l.publication_pending
      )
    )
  );

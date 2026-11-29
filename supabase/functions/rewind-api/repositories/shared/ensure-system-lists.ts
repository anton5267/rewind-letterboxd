import type { PgConnection } from "../../runtime/database.ts";

export async function ensureSystemLists(connection: PgConnection, userId: number) {
  // Serialize first-login requests for the same profile so each system list is
  // created once even when the browser fires multiple API calls concurrently.
  await connection.queryObject({ text: "SELECT pg_advisory_xact_lock($1::bigint)", args: [userId] });
  for (const [type, name, isPublic] of [["WATCHLIST", "Watchlist", false], ["WATCHED", "Watched", false], ["FAVORITES", "Favorites", false]] as const) {
    await connection.queryObject({
      text: `INSERT INTO rewind.lists (user_id, name, list_type, is_public)
             SELECT $1::BIGINT, $2::VARCHAR, $3::VARCHAR, $4::BOOLEAN
             WHERE NOT EXISTS (
               SELECT 1 FROM rewind.lists WHERE user_id = $1::BIGINT AND list_type = $3::VARCHAR
             )`,
      args: [userId, name, type, isPublic],
    });
  }
}

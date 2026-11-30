Deno.test("admin deletion rechecks the caller role after locking active admins", async () => {
  const migration = await Deno.readTextFile(
    new URL("../../migrations/20261130111613_admin_user_delete_and_activity.sql", import.meta.url),
  );
  const functionStart = migration.indexOf("CREATE OR REPLACE FUNCTION rewind.delete_supabase_profile_by_admin");
  const functionEnd = migration.indexOf("\n$$;", functionStart);
  if (functionStart < 0 || functionEnd < 0) throw new Error("Admin deletion function was not found in its migration");

  const body = migration.slice(functionStart, functionEnd);
  const adminLock = body.indexOf("ORDER BY id FOR UPDATE;");
  const postLockRecheck = body.indexOf("PERFORM 1 FROM rewind.users admin", adminLock);
  const targetRead = body.indexOf("SELECT role, is_active, supabase_user_id");
  const recheckBody = body.slice(postLockRecheck, targetRead);
  if (adminLock < 0 || postLockRecheck < 0 || targetRead < 0 || postLockRecheck <= adminLock
    || !recheckBody.includes("admin.id = v_admin_id")
    || !recheckBody.includes("admin.supabase_user_id = rewind.current_supabase_uid()")
    || !recheckBody.includes("admin.role = 'ADMIN' AND admin.is_active")
    || !recheckBody.includes("RAISE EXCEPTION 'Administrator access required'")) {
    throw new Error("Admin identity must be read from a fresh post-lock query before target lookup");
  }
});

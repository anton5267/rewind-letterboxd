import { createRewindApiHandler, RewindApiError, type RewindApiRepository } from "./handler.ts";

function handlerWith(overrides: Partial<RewindApiRepository> = {}) {
  return createRewindApiHandler({
    listGenres: async () => [],
    searchMovies: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getMovieDetails: async () => null,
    searchPeople: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getPersonFilmography: async () => null,
    ...overrides,
  }, ["https://anton5267.github.io"], {
    async verifyAccessToken(token) {
      if (!["admin", "member", "unconfirmed"].includes(token)) return null;
      return { id: token, email: `${token}@example.test`, emailConfirmed: token !== "unconfirmed", username: token };
    },
  });
}

const notice = {
  reason: "COMPLAINT",
  idempotencyKey: "d6621d9b-1d63-4f89-9b39-7757d0e3282c",
  titleUk: "Повідомлення про скаргу",
  bodyUk: "Ознайомтеся з правилами спільноти.",
  titleEn: "Complaint notice",
  bodyEn: "Please review the community guidelines.",
};

Deno.test("admin user notice and delete routes require confirmed auth and preserve scoped contracts", async () => {
  const calls: string[] = [];
  const handler = handlerWith({
    async deleteAdminUser(user, id) {
      calls.push(`delete:${user.id}:${id}`);
      if (user.id !== "admin") throw new RewindApiError(403, "Administrator access required");
      return true;
    },
    async createAdminUserNotice(user, id, body) {
      calls.push(`notice:${user.id}:${id}:${body.reason}`);
      if (user.id !== "admin") throw new RewindApiError(403, "Administrator access required");
      return { notificationId: 45, recipientId: id, createdAt: "2026-11-29T12:00:00Z" };
    },
  });

  const request = (path: string, method: string, token?: string, body?: unknown) => new Request(`https://project.supabase.co${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const anonymousDelete = await handler(request("/api/admin/users/900020", "DELETE"));
  const unconfirmedDelete = await handler(request("/api/admin/users/900020", "DELETE", "unconfirmed"));
  const invalidId = await handler(request("/api/admin/users/0", "DELETE", "admin"));
  const memberDelete = await handler(request("/api/admin/users/900020", "DELETE", "member"));
  const adminDelete = await handler(request("/api/admin/users/900020", "DELETE", "admin"));
  if (anonymousDelete.status !== 401 || unconfirmedDelete.status !== 401 || invalidId.status !== 400
    || memberDelete.status !== 403 || adminDelete.status !== 204) {
    throw new Error(`Unexpected delete route responses: ${JSON.stringify([anonymousDelete.status, unconfirmedDelete.status, invalidId.status, memberDelete.status, adminDelete.status])}`);
  }

  const anonymousNotice = await handler(request("/api/admin/users/900020/notice", "POST", undefined, notice));
  const unconfirmedNotice = await handler(request("/api/admin/users/900020/notice", "POST", "unconfirmed", notice));
  const invalidNotice = await handler(request("/api/admin/users/900020/notice", "POST", "admin", { ...notice, reason: "UPDATES" }));
  const memberNotice = await handler(request("/api/admin/users/900020/notice", "POST", "member", notice));
  const adminNotice = await handler(request("/api/admin/users/900020/notice", "POST", "admin", notice));
  const wrongMethod = await handler(request("/api/admin/users/900020/notice", "DELETE", "admin"));
  if (anonymousNotice.status !== 401 || unconfirmedNotice.status !== 401 || invalidNotice.status !== 400
    || memberNotice.status !== 403 || adminNotice.status !== 200 || wrongMethod.status !== 405
    || wrongMethod.headers.get("Allow") !== "POST, OPTIONS") {
    throw new Error(`Unexpected notice route responses: ${JSON.stringify([anonymousNotice.status, unconfirmedNotice.status, invalidNotice.status, memberNotice.status, adminNotice.status, wrongMethod.status])}`);
  }
  const body = await adminNotice.json();
  if (JSON.stringify(body) !== JSON.stringify({ notificationId: 45, recipientId: 900020, createdAt: "2026-11-29T12:00:00Z" })) {
    throw new Error(`Admin user notice response changed shape: ${JSON.stringify(body)}`);
  }
  if (JSON.stringify(calls) !== JSON.stringify(["delete:member:900020", "delete:admin:900020", "notice:member:900020:COMPLAINT", "notice:admin:900020:COMPLAINT"])) {
    throw new Error(`Unverified or malformed request reached a repository: ${JSON.stringify(calls)}`);
  }
});

import { createRewindApiHandler, parseSafeCount, RewindApiError, type AdminJournalArticleRequest, type InternalWorkerHandler, type RewindApiRepository, type RewindAuthVerifier } from "./handler.ts";
import type { AdminListResponse } from "./contracts/admin.ts";
import type { TmdbMovie } from "./tmdb.ts";

const pagesOrigin = "https://anton5267.github.io";

Deno.test("admin catalog review count accepts zero and rejects invalid counts", () => {
  if (parseSafeCount("0") !== 0 || parseSafeCount("7") !== 7) {
    throw new Error("Valid non-negative review counts were not preserved");
  }
  for (const invalid of ["-1", "1.5", "not-a-count", "9007199254740992"]) {
    let rejected = false;
    try { parseSafeCount(invalid); } catch { rejected = true; }
    if (!rejected) throw new Error(`Invalid count was accepted: ${invalid}`);
  }
});

function handlerWith(repository: Partial<RewindApiRepository>, worker?: InternalWorkerHandler) {
  return createRewindApiHandler({
    listGenres: async () => [],
    searchMovies: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getMovieDetails: async () => null,
    searchPeople: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getPersonFilmography: async () => null,
    ...repository,
  }, [pagesOrigin, "http://localhost:5173"], undefined, worker);
}

Deno.test("internal TMDB worker route is POST-only, private, and does not expose its secret header to browser CORS", async () => {
  const calls: string[] = [];
  const handler = handlerWith({}, async () => { calls.push("worker"); return new Response("ok", { status: 200 }); });
  const get = await handler(new Request("https://project.supabase.co/functions/v1/rewind-api/internal/tmdb-refresh"));
  const post = await handler(new Request("https://project.supabase.co/functions/v1/rewind-api/internal/tmdb-refresh", {
    method: "POST", headers: { Origin: pagesOrigin },
  }));
  const directPath = await handler(new Request("https://project.supabase.co/internal/tmdb-refresh", { method: "POST" }));
  if (get.status !== 405 || post.status !== 200 || calls.length !== 2
    || directPath.status !== 200
    || post.headers.get("Access-Control-Allow-Headers")?.includes("X-Rewind-Cron-Secret")) {
    throw new Error(`Internal route contract failed: ${JSON.stringify({ get: get.status, post: post.status, directPath: directPath.status, calls })}`);
  }
  const missingWorker = await handlerWith({})(new Request("https://project.supabase.co/functions/v1/rewind-api/internal/tmdb-refresh", { method: "POST" }));
  if (missingWorker.status !== 404) throw new Error("Unconfigured internal worker route was not closed");
});

Deno.test("public TMDB discovery validates filters, returns cached-public data, and never imports", async () => {
  const discoveryCalls: unknown[] = [];
  let imports = 0;
  const handler = handlerWith({
    discoverTmdbCatalog: async (input) => {
      discoveryCalls.push(input);
      return { content: [{ tmdbId: 2, title: "Popular", releaseDate: "2024-02-03", overview: "Plot", posterUrl: null, voteAverage: 8.1 }], page: input.page, totalPages: 12, totalResults: 90 };
    },
    importTmdbCatalogMovie: async () => { imports++; return { movieId: 20, title: "Imported" }; },
  });
  const response = await handler(new Request(`https://project.supabase.co/api/tmdb/movies/discover?page=2&genreId=18&year=2020&minRating=7.5&language=uk`, {
    headers: { Origin: pagesOrigin },
  }));
  const body = await response.json();
  if (response.status !== 200 || body.page !== 2 || body.totalPages !== 12
    || response.headers.get("Cache-Control") !== "public, max-age=120, stale-while-revalidate=300"
    || response.headers.get("Access-Control-Allow-Origin") !== pagesOrigin
    || JSON.stringify(discoveryCalls[0]) !== JSON.stringify({ page: 2, year: 2020, genreId: 18, minRating: 7.5, language: "uk" })
    || imports !== 0) {
    throw new Error(`Public TMDB discovery contract failed: ${JSON.stringify({ status: response.status, body, cache: response.headers.get("Cache-Control"), calls: discoveryCalls, imports })}`);
  }
  for (const query of ["page=0", "page=1251", "genreId=-1", "year=1800", "minRating=10.1", "language=fr"]) {
    const invalid = await handler(new Request(`https://project.supabase.co/api/tmdb/movies/discover?${query}`));
    if (invalid.status !== 400) throw new Error(`Invalid discovery filter ${query} returned ${invalid.status}`);
  }
  if (discoveryCalls.length !== 1 || imports !== 0) throw new Error("Invalid or read-only discovery called a provider import");
});

Deno.test("public TMDB movie preview validates inputs, returns localized cached data, and never imports", async () => {
  const calls: unknown[] = [];
  let imports = 0;
  const movie: TmdbMovie = {
    tmdbId: 55, imdbId: "tt55", originalLanguage: "uk", title: "Фільм", runtime: 120, releaseDate: "2025-01-02",
    overview: "Опис", posterUrl: "https://image.tmdb.org/t/p/w500/poster.jpg", backdropUrl: null,
    trailerUrl: null, voteAverage: 8.4, voteCount: 900, genres: [{ tmdbId: 18, name: "Drama" }],
    cast: [], directors: [], producers: [], similarTmdbIds: [],
  };
  const handler = handlerWith({
    getTmdbMoviePreview: async (tmdbId, language) => { calls.push([tmdbId, language]); return movie; },
    importTmdbCatalogMovie: async () => { imports++; return { movieId: 5, title: "Фільм" }; },
  });
  const response = await handler(new Request("https://project.supabase.co/api/tmdb/movies/55?language=uk", {
    headers: { Origin: pagesOrigin },
  }));
  const body = await response.json();
  if (response.status !== 200 || body.tmdbId !== 55 || body.title !== "Фільм"
    || response.headers.get("Cache-Control") !== "public, max-age=300, stale-while-revalidate=600"
    || response.headers.get("Access-Control-Allow-Origin") !== pagesOrigin
    || JSON.stringify(calls) !== JSON.stringify([[55, "uk"]]) || imports !== 0) {
    throw new Error(`TMDB preview contract failed: ${JSON.stringify({ status: response.status, body, cache: response.headers.get("Cache-Control"), calls, imports })}`);
  }
  for (const path of ["/api/tmdb/movies/0", "/api/tmdb/movies/not-a-number", "/api/tmdb/movies/9007199254740992", "/api/tmdb/movies/55?language=fr"]) {
    const invalid = await handler(new Request(`https://project.supabase.co${path}`));
    if (invalid.status !== 400) throw new Error(`Invalid preview request ${path} returned ${invalid.status}`);
  }
  const wrongMethod = await handler(new Request("https://project.supabase.co/api/tmdb/movies/55", { method: "POST" }));
  if (wrongMethod.status !== 405 || calls.length !== 1 || imports !== 0) throw new Error("Invalid preview request reached the provider or import path");
});

Deno.test("TMDB preview maps provider not-found to a sanitized 404", async () => {
  const handler = handlerWith({
    getTmdbMoviePreview: async () => { throw new RewindApiError(404, "TMDB movie not found"); },
  });
  const response = await handler(new Request("https://project.supabase.co/api/tmdb/movies/55"));
  const body = await response.json();
  if (response.status !== 404 || body.message !== "TMDB movie not found" || JSON.stringify(body).includes("api_key")) {
    throw new Error(`TMDB preview 404 was not sanitized: ${JSON.stringify({ status: response.status, body })}`);
  }
});

Deno.test("TMDB preview 404 can point to the matching published REWIND film", async () => {
  const lookups: number[] = [];
  const repository = {
    getTmdbMoviePreview: async () => { throw new RewindApiError(404, "TMDB movie not found"); },
    findPublishedMovieIdByTmdbId: async (id: number) => {
      lookups.push(id);
      return id === 1608982 ? 19 : null;
    },
  };
  const handler = handlerWith(repository);
  const linked = await handler(new Request("https://project.supabase.co/api/tmdb/movies/1608982?language=uk"));
  const missing = await handler(new Request("https://project.supabase.co/api/tmdb/movies/123?language=en"));
  const unavailable = await handlerWith({ ...repository, getTmdbMoviePreview: async () => { throw new RewindApiError(502, "TMDB unavailable"); } })(
    new Request("https://project.supabase.co/api/tmdb/movies/1608982"),
  );
  if (linked.status !== 404 || linked.headers.get("Cache-Control") !== "no-store" || (await linked.json()).rewindMovieId !== 19
    || missing.status !== 404 || "rewindMovieId" in await missing.json()
    || unavailable.status !== 502 || "rewindMovieId" in await unavailable.json() || lookups.join(",") !== "1608982,123") {
    throw new Error("TMDB 404 did not expose only the matching published film");
  }
});

Deno.test("public TMDB routes accept app page 1250 and forward it unchanged", async () => {
  const calls: unknown[] = [];
  const handler = handlerWith({
    searchTmdbCatalog: async (_query, _year, page, language) => {
      calls.push(["search", page, language]);
      return { content: [], page, totalPages: 1250, totalResults: 10000 };
    },
    discoverTmdbCatalog: async (input) => {
      calls.push(["discover", input.page, input.language]);
      return { content: [], page: input.page, totalPages: 1250, totalResults: 10000 };
    },
  });

  const search = await handler(new Request("https://project.supabase.co/api/tmdb/movies/search?q=Movie&page=1250&language=en"));
  const discovery = await handler(new Request("https://project.supabase.co/api/tmdb/movies/discover?page=1250&language=uk"));
  if (search.status !== 200 || discovery.status !== 200
    || JSON.stringify(calls) !== JSON.stringify([["search", 1250, "en"], ["discover", 1250, "uk"]])) {
    throw new Error(`TMDB app page upper bound was not forwarded: ${JSON.stringify({ search: search.status, discovery: discovery.status, calls })}`);
  }
});

function authHandler(overrides: Partial<RewindApiRepository> = {}, valid = true, confirmed = true, authOverrides: Partial<RewindAuthVerifier> = {}) {
  return createRewindApiHandler({
    listGenres: async () => [],
    searchMovies: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getMovieDetails: async () => null,
    searchPeople: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getPersonFilmography: async () => null,
    getOrCreateCurrentUser: async () => ({ id: 42, username: "cinephile", role: "USER", avatarUrl: null }),
    getMyRating: async () => null,
    setMyRating: async () => undefined,
    deleteMyRating: async () => undefined,
    getMyMovieStatus: async () => ({ inWatchlist: false, watched: false, favorite: false, myRating: null }),
    setMyMovieFlag: async () => undefined,
    deleteMyMovieFlag: async () => undefined,
    ...overrides,
  }, [pagesOrigin], {
    async verifyAccessToken(token) {
      if (!valid || token !== "valid-token") return null;
      return { id: "supabase-uuid", email: "person@example.test", emailConfirmed: confirmed, username: "cinephile" };
    },
    ...authOverrides,
  });
}

Deno.test("GET /api/users/me verifies bearer token and returns REWIND profile shape", async () => {
  const handler = authHandler();
  const response = await handler(new Request("https://project.supabase.co/api/users/me", {
    headers: { Origin: pagesOrigin, Authorization: "Bearer valid-token" },
  }));
  if (response.status !== 200) throw new Error(`Expected 200, got ${response.status}`);
  if (response.headers.get("Cache-Control") !== "no-store") throw new Error("Account responses must not be cached");
  const body = await response.json();
  if (JSON.stringify(body) !== JSON.stringify({ id: 42, username: "cinephile", role: "USER", avatarUrl: null })) {
    throw new Error(`Unexpected account response: ${JSON.stringify(body)}`);
  }
});

Deno.test("GET /api/users/me rejects missing and invalid tokens", async () => {
  for (const [handler, headers] of [
    [authHandler(), {}],
    [authHandler({}, false), { Authorization: "Bearer invalid-token" }],
  ] as const) {
    const response = await handler(new Request("https://project.supabase.co/api/users/me", { headers }));
    if (response.status !== 401) throw new Error(`Expected 401, got ${response.status}`);
  }
});

Deno.test("GET /api/users/me requires confirmed email before creating a profile", async () => {
  let provisioned = false;
  const handler = authHandler({
    async getOrCreateCurrentUser() { provisioned = true; return { id: 1, username: "x", role: "USER", avatarUrl: null }; },
  }, true, false);
  const response = await handler(new Request("https://project.supabase.co/api/users/me", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  if (response.status !== 401 || provisioned) throw new Error("Unconfirmed email must not provision a REWIND profile");
});

Deno.test("GET /api/profile/me/usage returns only the confirmed account's private monthly caps", async () => {
  const calls: string[] = [];
  const usage = { monthlyReviewLimit: 12, reviewsUsed: 3, reviewsRemaining: 9, monthlyListLimit: 8, listsUsed: 2, listsRemaining: 6, contentCharacterLimit: 500 };
  const handler = authHandler({
    async getMyContentUsage(actor) { calls.push(actor.id); return usage; },
  });
  const response = await handler(new Request("https://project.supabase.co/api/profile/me/usage", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  if (response.status !== 200 || response.headers.get("Cache-Control") !== "no-store"
    || JSON.stringify(await response.json()) !== JSON.stringify(usage) || JSON.stringify(calls) !== JSON.stringify(["supabase-uuid"])) {
    throw new Error(`Private usage response was not scoped or uncached: ${JSON.stringify({ status: response.status, cache: response.headers.get("Cache-Control"), calls })}`);
  }
  const unauthenticated = await handler(new Request("https://project.supabase.co/api/profile/me/usage"));
  const unconfirmed = await authHandler({ async getMyContentUsage() { throw new Error("must not be called"); } }, true, false)(new Request("https://project.supabase.co/api/profile/me/usage", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  if (unauthenticated.status !== 401 || unconfirmed.status !== 401 || calls.length !== 1) {
    throw new Error(`Private usage endpoint accepted an unauthenticated account: ${JSON.stringify({ unauthenticated: unauthenticated.status, unconfirmed: unconfirmed.status, calls })}`);
  }
});

Deno.test("GET /api/users/popular-reviewers can return 24 accounts for the reviewer table and member rail", async () => {
  const requestedSizes: number[] = [];
  const handler = handlerWith({
    async getPopularReviewers(size) { requestedSizes.push(size); return []; },
  });
  for (const size of ["24", "500"]) {
    const response = await handler(new Request(`https://project.supabase.co/api/users/popular-reviewers?size=${size}`));
    if (response.status !== 200) throw new Error(`Expected 200, got ${response.status}`);
  }
  if (requestedSizes.join(",") !== "24,24") {
    throw new Error(`Expected the route to cap requests at 24, got ${requestedSizes.join(",")}`);
  }
});

Deno.test("GET /api/users/popular-reviewers/page returns page content and the actual result count", async () => {
  const requested: unknown[] = [];
  const handler = handlerWith({
    async getPopularReviewersPage(page, size, query) {
      requested.push(page, size, query);
      return { content: [], totalPages: 40, totalElements: 400, number: page, size };
    },
  });
  const response = await handler(new Request("https://project.supabase.co/api/users/popular-reviewers/page?page=39&size=10&q=%20Cinephage%20"));
  const body = await response.json();
  if (response.status !== 200 || JSON.stringify(body) !== JSON.stringify({ content: [], totalPages: 40, totalElements: 400, number: 39, size: 10 })) {
    throw new Error(`Unexpected popular reviewer page response: ${response.status} ${JSON.stringify(body)}`);
  }
  if (JSON.stringify(requested) !== JSON.stringify([39, 10, "Cinephage"])) throw new Error(`Unexpected repository arguments: ${JSON.stringify(requested)}`);
  const tooLong = await handler(new Request(`https://project.supabase.co/api/users/popular-reviewers/page?q=${"x".repeat(81)}`));
  if (tooLong.status !== 400) throw new Error(`Expected overlong reviewer query to return 400, got ${tooLong.status}`);
});

Deno.test("GET /api/users/me rejects an inactive REWIND account", async () => {
  const handler = authHandler({
    async getOrCreateCurrentUser() { throw new RewindApiError(403, "Account is inactive"); },
  });
  const response = await handler(new Request("https://project.supabase.co/api/users/me", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  if (response.status !== 403) throw new Error(`Expected inactive account to return 403, got ${response.status}`);
});

Deno.test("review reports require authentication, validate reasons, preserve own report status, and populate the admin queue", async () => {
  const calls: unknown[] = [];
  const handler = authHandler({
    async getMyReviewReport(_user, reviewId) {
      calls.push(["status", reviewId]);
      return { reported: true, report: { id: 9, reason: "SPAM", createdAt: "2026-11-10T12:00:00Z" } };
    },
    async reportReview(_user, reviewId, reason) {
      calls.push(["report", reviewId, reason]);
      return { id: 9, reason, createdAt: "2026-11-10T12:00:00Z" };
    },
    async getAdminReportedReviews(_user, page, size) {
      calls.push(["admin-reports", page, size]);
      return { content: [{ id: 4, movieId: 7, movieTitle: "Film", userId: 3, username: "member", email: "member@example.invalid", content: "Review",
        rating: 4, isHidden: false, moderatedReason: null, moderatedAt: null, createdAt: "2026-11-08T12:00:00Z",
        reportId: 9, reportReason: "SPAM", reportCreatedAt: "2026-11-10T12:00:00Z", likesCount: 2, commentsCount: 1 }],
        totalPages: 1, totalElements: 1, number: page };
    },
  });
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "application/json" };
  const unauthorized = await authHandler({})(new Request("https://project.supabase.co/api/reviews/4/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: "SPAM" }) }));
  const status = await handler(new Request("https://project.supabase.co/api/reviews/4/report", { headers }));
  const invalid = await handler(new Request("https://project.supabase.co/api/reviews/4/report", { method: "POST", headers, body: JSON.stringify({ reason: "OTHER" }) }));
  const submitted = await handler(new Request("https://project.supabase.co/api/reviews/4/report", { method: "POST", headers, body: JSON.stringify({ reason: "BULLYING" }) }));
  const queue = await handler(new Request("https://project.supabase.co/api/admin/reported-reviews?page=2&size=100", { headers }));
  const queueBody = await queue.json();
  const deniedQueue = await authHandler({ async getAdminReportedReviews() { throw new RewindApiError(403, "Administrator access required"); } })(
    new Request("https://project.supabase.co/api/admin/reported-reviews", { headers }));
  if (unauthorized.status !== 401 || status.status !== 200 || !(await status.json()).reported
    || invalid.status !== 400 || submitted.status !== 200 || (await submitted.json()).reason !== "BULLYING"
    || queue.status !== 200 || queueBody.content[0].commentsCount !== 1 || queueBody.content[0].email !== "member@example.invalid"
    || deniedQueue.status !== 403 || JSON.stringify(calls) !== JSON.stringify([
      ["status", 4], ["report", 4, "BULLYING"], ["admin-reports", 2, 50],
    ])) {
    throw new Error(`Review report contract changed: ${JSON.stringify({ calls, statuses: [status.status, invalid.status, submitted.status, queue.status, deniedQueue.status] })}`);
  }
});

Deno.test("admin report dismissal requires an administrator and records the selected report", async () => {
  const dismissedIds: number[] = [];
  const handler = authHandler({
    async dismissAdminReviewReport(_user, reportId) { dismissedIds.push(reportId); return reportId === 23; },
  });
  const headers = { Authorization: "Bearer valid-token" };
  const dismissed = await handler(new Request("https://project.supabase.co/api/admin/reported-reviews/23/dismiss", { method: "POST", headers }));
  const missing = await handler(new Request("https://project.supabase.co/api/admin/reported-reviews/24/dismiss", { method: "POST", headers }));
  const denied = await authHandler({ async dismissAdminReviewReport() { throw new RewindApiError(403, "Administrator access required"); } })(
    new Request("https://project.supabase.co/api/admin/reported-reviews/23/dismiss", { method: "POST", headers }));
  const unauthorized = await authHandler({})(
    new Request("https://project.supabase.co/api/admin/reported-reviews/23/dismiss", { method: "POST" }));
  const wrongMethod = await handler(new Request("https://project.supabase.co/api/admin/reported-reviews/23/dismiss", { method: "DELETE", headers }));
  if (dismissed.status !== 204 || JSON.stringify(dismissedIds) !== JSON.stringify([23, 24]) || missing.status !== 404 || denied.status !== 403
    || unauthorized.status !== 401 || wrongMethod.status !== 405) {
    throw new Error(`Unexpected report dismissal contract: ${JSON.stringify({ statuses: [dismissed.status, missing.status, denied.status, unauthorized.status, wrongMethod.status], dismissedIds })}`);
  }
});

Deno.test("comment and list report routes enforce auth, validate reasons, and expose isolated admin queues", async () => {
  const calls: unknown[] = [];
  const handler = authHandler({
    async getMyCommentReport(_user, id) { calls.push(["comment-status", id]); return { reported: false, report: null }; },
    async reportComment(_user, id, reason) { calls.push(["comment-report", id, reason]); return { id: 31, reason, createdAt: "2026-11-13T05:00:00Z" }; },
    async getMyListReport(_user, id) { calls.push(["list-status", id]); return { reported: true, report: { id: 32, reason: "SPAM", createdAt: "2026-11-13T05:00:00Z" } }; },
    async reportList(_user, id, reason) { calls.push(["list-report", id, reason]); return { id: 32, reason, createdAt: "2026-11-13T05:00:00Z" }; },
    async getAdminReportedComments(_user, page, size) { calls.push(["admin-comments", page, size]); return { content: [], totalPages: 0, totalElements: 0, number: page }; },
    async getAdminCommentHistory(_user, id) { calls.push(["comment-history", id]); return []; },
    async getAdminReviewHistory(_user, id) { calls.push(["review-history", id]); return []; },
    async getAdminReportedLists(_user, page, size) { calls.push(["admin-lists", page, size]); return { content: [], totalPages: 0, totalElements: 0, number: page }; },
    async dismissAdminCommentReport(_user, id) { calls.push(["dismiss-comment", id]); return id === 41; },
    async dismissAdminListReport(_user, id) { calls.push(["dismiss-list", id]); return id === 42; },
  });
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "application/json" };
  const unauthorized = await authHandler({}).call(null, new Request("https://project.supabase.co/api/comments/8/report"));
  const commentStatus = await handler(new Request("https://project.supabase.co/api/comments/8/report", { headers }));
  const comment = await handler(new Request("https://project.supabase.co/api/comments/8/report", { method: "POST", headers, body: JSON.stringify({ reason: "BULLYING" }) }));
  const listStatus = await handler(new Request("https://project.supabase.co/api/lists/public/9/report", { headers }));
  const badReason = await handler(new Request("https://project.supabase.co/api/lists/public/9/report", { method: "POST", headers, body: JSON.stringify({ reason: "OTHER" }) }));
  const comments = await handler(new Request("https://project.supabase.co/api/admin/reported-comments?page=1&size=90", { headers }));
  const lists = await handler(new Request("https://project.supabase.co/api/admin/reported-lists", { headers }));
  const dismissComment = await handler(new Request("https://project.supabase.co/api/admin/reported-comments/41/dismiss", { method: "POST", headers }));
  const commentHistory = await handler(new Request("https://project.supabase.co/api/admin/comments/41/history", { headers }));
  const reviewHistory = await handler(new Request("https://project.supabase.co/api/admin/reviews/40/history", { headers }));
  const dismissList = await handler(new Request("https://project.supabase.co/api/admin/reported-lists/42/dismiss", { method: "POST", headers }));
  const denied = await authHandler({ async getAdminReportedComments() { throw new RewindApiError(403, "Administrator access required"); } })(
    new Request("https://project.supabase.co/api/admin/reported-comments", { headers }));
  if (unauthorized.status !== 401 || commentStatus.status !== 200 || comment.status !== 200
    || listStatus.status !== 200 || !(await listStatus.json()).reported || badReason.status !== 400
    || comments.status !== 200 || lists.status !== 200 || dismissComment.status !== 204 || commentHistory.status !== 200 || reviewHistory.status !== 200 || dismissList.status !== 204 || denied.status !== 403
    || JSON.stringify(calls) !== JSON.stringify([
      ["comment-status", 8], ["comment-report", 8, "BULLYING"], ["list-status", 9],
      ["admin-comments", 1, 50], ["admin-lists", 0, 20], ["dismiss-comment", 41], ["comment-history", 41], ["review-history", 40], ["dismiss-list", 42],
    ])) {
    throw new Error(`Comment/list report API contract failed: ${JSON.stringify({ calls, statuses: [unauthorized.status, commentStatus.status, comment.status, listStatus.status, badReason.status, comments.status, lists.status, dismissComment.status, dismissList.status, denied.status] })}`);
  }
});

Deno.test("DELETE /api/profile/me verifies the current password before deleting", async () => {
  let verifiedUserId = "";
  let verifiedPassword = "";
  let deleted = false;
  let identityCleanupCalls = 0;
  const handler = authHandler({
    async deleteMyAccount(user) { deleted = true; return user.id === "supabase-uuid"; },
  }, true, true, {
    async verifyCurrentPassword(user, password) { verifiedUserId = user.id; verifiedPassword = password; },
    async processPendingIdentityDeletion() { identityCleanupCalls++; },
  });
  const response = await handler(new Request("https://project.supabase.co/api/profile/me", {
    method: "DELETE",
    headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "current-password" }),
  }));
  if (response.status !== 204 || verifiedUserId !== "supabase-uuid" || verifiedPassword !== "current-password" || !deleted || identityCleanupCalls !== 1) {
    throw new Error(`Account deletion order or result changed: status=${response.status}; verified=${verifiedUserId}; deleted=${deleted}; cleanup=${identityCleanupCalls}`);
  }
});

Deno.test("DELETE /api/profile/me preserves the account when server deletion credentials are missing", async () => {
  let cleanupCalls = 0;
  const handler = authHandler({
    async deleteMyAccount() { throw new RewindApiError(503, "Account deletion is not configured"); },
  }, true, true, {
    async verifyCurrentPassword() {},
    async processPendingIdentityDeletion() { cleanupCalls++; },
  });
  const response = await handler(new Request("https://project.supabase.co/api/profile/me", {
    method: "DELETE",
    headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "current-password" }),
  }));
  if (response.status !== 503 || cleanupCalls !== 0) {
    throw new Error(`Unconfigured deletion must return 503 without invoking identity cleanup; status=${response.status}; cleanup=${cleanupCalls}`);
  }
});

Deno.test("rating endpoints require a confirmed Supabase user and keep private responses uncached", async () => {
  const handler = authHandler({}, false);
  const response = await handler(new Request("https://project.supabase.co/api/movies/7/rating/me", {
    headers: { Authorization: "Bearer invalid-token" },
  }));
  if (response.status !== 401) throw new Error(`Expected 401, got ${response.status}`);
  if (response.headers.get("Cache-Control") !== "no-store") throw new Error("Private rating responses must not be cached");
});

Deno.test("GET /api/movies/:id/rating/me returns 204 when the user has not rated", async () => {
  const handler = authHandler();
  const response = await handler(new Request("https://project.supabase.co/api/movies/7/rating/me", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  if (response.status !== 204) throw new Error(`Expected 204, got ${response.status}`);
});

Deno.test("movie status requires a confirmed user and returns the Spring API contract", async () => {
  const handler = authHandler({
    async getMyMovieStatus() { return { inWatchlist: true, watched: false, favorite: true, myRating: 4 }; },
  });
  const response = await handler(new Request("https://project.supabase.co/api/movies/7/status/me", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const body = await response.json();
  if (response.status !== 200 || JSON.stringify(body) !== JSON.stringify({
    inWatchlist: true, watched: false, favorite: true, myRating: 4,
  })) throw new Error(`Unexpected movie status response: ${JSON.stringify(body)}`);
});

Deno.test("GET /api/profile/me verifies identity and returns the private profile contract uncached", async () => {
  const profile = {
    id: 42, username: "cinephile", displayName: "Cinephile", email: "person@example.test",
    role: "USER", avatarUrl: null, bio: "Loves thoughtful film stories.", supabaseLinked: true,
    stats: { ratings: 1, reviews: 0, watched: 2, watchlist: 3, favorites: 0 },
    lists: [{ id: 5, name: "Watchlist", listType: "WATCHLIST", isPublic: false }],
    recentRatings: [], recentReviews: [],
  };
  let requestedUser = "";
  const handler = authHandler({ async getMyProfile(user) { requestedUser = user.id; return profile; } });
  const response = await handler(new Request("https://project.supabase.co/api/profile/me", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const body = await response.json();
  if (response.status !== 200 || requestedUser !== "supabase-uuid"
    || response.headers.get("Cache-Control") !== "no-store"
    || JSON.stringify(body) !== JSON.stringify(profile) || body.bio !== "Loves thoughtful film stories.") {
    throw new Error(`Unexpected private profile response: ${JSON.stringify(body)}`);
  }
});

Deno.test("PATCH /api/profile/me validates and persists only profile fields", async () => {
  let update: { displayName?: string; avatarUrl?: string; bio?: string; location?: string; pronoun?: string } | null = null;
  const profile = {
    id: 42, username: "cinephile", displayName: "New name", email: "person@example.test",
    role: "USER", avatarUrl: "https://example.test/avatar.png", supabaseLinked: true,
    stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
    lists: [], recentRatings: [], recentReviews: [],
  };
  const handler = authHandler({
    async updateMyProfile(_user, value) { update = value; },
    async getMyProfile() { return profile; },
  });
  const invalid = await handler(new Request("https://project.supabase.co/api/profile/me", {
    method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: "x", avatarUrl: "javascript:alert(1)", bio: "x".repeat(501) }),
  }));
  if (invalid.status !== 400 || update !== null) throw new Error("Invalid profile content reached the repository");

  const valid = await handler(new Request("https://project.supabase.co/api/profile/me", {
    method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: "New name", avatarUrl: "https://example.test/avatar.png", bio: "Film fan.", location: " Berlin ", pronoun: "She / her", role: "ADMIN" }),
  }));
  const body = await valid.json();
  if (valid.status !== 200 || JSON.stringify(update) !== JSON.stringify({
    displayName: "New name", avatarUrl: "https://example.test/avatar.png", bio: "Film fan.", location: "Berlin", pronoun: "She / her",
  }) || body.role !== "USER") {
    throw new Error(`Unexpected profile update response: ${JSON.stringify(body)}`);
  }

  for (const fields of [{ location: "x".repeat(81) }, { pronoun: "unsupported" }, { location: 7 }, { pronoun: ["She / her"] }]) {
    const invalidFields = await handler(new Request("https://project.supabase.co/api/profile/me", { method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify(fields) }));
    if (invalidFields.status !== 400) throw new Error("Invalid identity fields reached persistence");
  }
  const clear = await handler(new Request("https://project.supabase.co/api/profile/me", {
    method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ bio: "" }),
  }));
  if (clear.status !== 200 || JSON.stringify(update) !== JSON.stringify({ bio: "" })) {
    throw new Error("An empty bio should clear only the bio field.");
  }
});

Deno.test("PATCH /api/profile/me rejects missing, invalid, and unconfirmed sessions before updating", async () => {
  let updateCalls = 0;
  const repository = { async updateMyProfile() { updateCalls++; } };
  const requests = [
    [authHandler(repository), new Request("https://project.supabase.co/api/profile/me", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bio: "Should not persist" }),
    })],
    [authHandler(repository), new Request("https://project.supabase.co/api/profile/me", {
      method: "PATCH", headers: { Authorization: "Bearer invalid-token", "Content-Type": "application/json" },
      body: JSON.stringify({ bio: "Should not persist" }),
    })],
    [authHandler(repository, true, false), new Request("https://project.supabase.co/api/profile/me", {
      method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
      body: JSON.stringify({ bio: "Should not persist" }),
    })],
  ] as const;

  const responses = await Promise.all(requests.map(([handler, request]) => handler(request)));
  if (responses.some((response) => response.status !== 401) || updateCalls !== 0) {
    throw new Error(`Unauthenticated profile updates must stop before persistence; statuses=${responses.map((response) => response.status)}; calls=${updateCalls}`);
  }
});

Deno.test("PUT /api/profile/me/password reauthenticates and preserves the Spring response contract", async () => {
  let changed: [string, string, string] | null = null;
  const handler = createRewindApiHandler({
    listGenres: async () => [],
    searchMovies: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getMovieDetails: async () => null,
    searchPeople: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getPersonFilmography: async () => null,
  }, [pagesOrigin], {
    async verifyAccessToken(token) {
      return token === "valid-token"
        ? { id: "supabase-uuid", email: "person@example.test", emailConfirmed: true, username: "cinephile" }
        : null;
    },
    async changePassword(user, currentPassword, newPassword) {
      changed = [user.id, currentPassword, newPassword];
    },
  });

  const invalid = await handler(new Request("https://project.supabase.co/api/profile/me/password", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "old", newPassword: "short" }),
  }));
  if (invalid.status !== 400 || changed !== null) throw new Error("Invalid password reached Supabase Auth");

  const response = await handler(new Request("https://project.supabase.co/api/profile/me/password", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "old-password", newPassword: "new-password" }),
  }));
  const body = await response.json();
  if (response.status !== 200 || JSON.stringify(changed) !== JSON.stringify(["supabase-uuid", "old-password", "new-password"])
    || body !== "Password changed" || response.headers.get("Cache-Control") !== "no-store") {
    throw new Error(`Unexpected password update result: ${JSON.stringify({ status: response.status, body, changed })}`);
  }
});

Deno.test("PUT /api/profile/me/password rejects unauthenticated requests and maps provider errors", async () => {
  const unauthorized = authHandler();
  const response = await unauthorized(new Request("https://project.supabase.co/api/profile/me/password", {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "old-password", newPassword: "new-password" }),
  }));
  if (response.status !== 401) throw new Error(`Expected 401, got ${response.status}`);

  const providerError = createRewindApiHandler({
    listGenres: async () => [], searchMovies: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getMovieDetails: async () => null, searchPeople: async (params) => ({ content: [], totalPages: 0, totalElements: 0, number: params.page }),
    getPersonFilmography: async () => null,
  }, [pagesOrigin], {
    async verifyAccessToken() { return { id: "supabase-uuid", email: "person@example.test", emailConfirmed: true, username: "cinephile" }; },
    async changePassword() { throw new RewindApiError(429, "Too many authentication attempts"); },
  });
  const throttled = await providerError(new Request("https://project.supabase.co/api/profile/me/password", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "old-password", newPassword: "new-password" }),
  }));
  if (throttled.status !== 429) throw new Error(`Expected 429, got ${throttled.status}`);
});

Deno.test("profile collections preserve paging and cap page size", async () => {
  let args: [string, number, number] | null = null;
  const handler = authHandler({
    async getMyProfileCollection(_user, collection, page, size) {
      if (collection !== "ratings") throw new Error("Unexpected collection name");
      args = [collection, page, size];
      return { content: [{ movieId: 17, rating: 5 }], totalPages: 1, totalElements: 1, number: page };
    },
  });
  const response = await handler(new Request("https://project.supabase.co/api/profile/me/ratings?page=2&size=100", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const body = await response.json();
  if (response.status !== 200 || JSON.stringify(args) !== JSON.stringify(["ratings", 2, 50])
    || body.number !== 2 || body.content[0].movieId !== 17) {
    throw new Error(`Unexpected profile collection response: ${JSON.stringify(body)}`);
  }
});

Deno.test("profile endpoints reject unauthenticated requests and invalid pages", async () => {
  const handler = authHandler({ async getMyProfileCollection() {
    return { content: [], totalPages: 0, totalElements: 0, number: 0 };
  } });
  const unauthenticated = await handler(new Request("https://project.supabase.co/api/profile/me"));
  const invalidPage = await handler(new Request("https://project.supabase.co/api/profile/me/reviews?page=-1", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  if (unauthenticated.status !== 401 || invalidPage.status !== 400) {
    throw new Error(`Unexpected statuses ${unauthenticated.status}/${invalidPage.status}`);
  }
});

Deno.test("public review feeds preserve API page shape, filter name, and clamp size", async () => {
  const feeds: string[] = [];
  const handler = handlerWith({
    async getPublicReviewFeed(feed, page, size) {
      feeds.push(`${feed}:${page}:${size}`);
      return {
        content: [{
          id: 9, movieId: 12, movieTitle: "Example Film", userId: 4, username: "reviewer",
          content: "A thoughtful review", rating: 5, createdAt: "2026-11-09T12:00:00Z",
          moviePhotoUrl: null, userAvatarUrl: null,
        }],
        totalPages: 3, totalElements: 41, number: page,
      };
    },
  });
  const recent = await handler(new Request("https://project.supabase.co/api/reviews/recent?page=2&size=100"));
  const popular = await handler(new Request("https://project.supabase.co/api/reviews/popular?page=-2&size=0"));
  const body = await recent.json();
  if (recent.status !== 200 || popular.status !== 200
    || feeds.join(",") !== "recent:2:20,popular:0:1"
    || body.totalElements !== 41 || body.number !== 2 || body.content[0].movieId !== 12
    || body.content[0].userAvatarUrl !== null) {
    throw new Error(`Unexpected review feed contract or query: ${JSON.stringify({ feeds, body })}`);
  }
});

Deno.test("public review feeds reject other methods and unknown routes stay closed", async () => {
  const handler = handlerWith({
    async getPublicReviewFeed(_feed, page, _size) {
      return { content: [], totalPages: 0, totalElements: 0, number: page };
    },
  });
  const wrongMethod = await handler(new Request("https://project.supabase.co/api/reviews/recent", { method: "POST" }));
  const unknown = await handler(new Request("https://project.supabase.co/api/reviews/unknown"));
  if (wrongMethod.status !== 405 || unknown.status !== 404) {
    throw new Error(`Unexpected review route statuses ${wrongMethod.status}/${unknown.status}`);
  }
});

Deno.test("public list feeds preserve paging and tag filters across Spring routes", async () => {
  const calls: string[] = [];
  const page = { content: [], totalPages: 2, totalElements: 25, number: 0 };
  const handler = handlerWith({
    async getPublicLists(feed, tag, currentPage, size) {
      calls.push(`${feed}:${tag ?? "-"}:${currentPage}:${size}`);
      return { ...page, number: currentPage };
    },
  });
  const all = await handler(new Request("https://project.supabase.co/api/lists/public?tag=SCI-FI&size=100"));
  const popular = await handler(new Request("https://project.supabase.co/api/lists/public/popular?page=2&size=0"));
  const recent = await handler(new Request("https://project.supabase.co/api/lists/public/recently-liked"));
  const team = await handler(new Request("https://project.supabase.co/api/lists/public/team"));
  const featured = await handler(new Request("https://project.supabase.co/api/lists/public/featured"));
  const body = await all.json();
  if ([all, popular, recent, team, featured].some((response) => response.status !== 200)
    || calls.join(",") !== "all:sci-fi:0:50,popular:-:2:1,recently-liked:-:0:20,team:-:0:20,featured:-:0:20"
    || body.totalElements !== 25 || [all, popular, recent, team, featured].some(response => response.headers.get("Cache-Control") !== "no-store")) {
    throw new Error(`Unexpected public list page contract: ${JSON.stringify({ calls, body })}`);
  }
});

Deno.test("public list detail hides unknown lists and has a separate authenticated like status", async () => {
  const detail = {
    id: 8, name: "Space films", description: null, ownerId: 3, ownerUsername: "filmfan",
    ownerAvatarUrl: null, tags: ["Sci-Fi"], likeCount: 2, isRanked: false, publishedAt: "2026-11-28T12:00:00Z",
    movies: [{ id: 20, title: "Arrival", releaseDate: "2016-11-11", rating: 7.9, photoUrl: null }],
  };
  const handler = authHandler({
    async getPublicList(id) { return id === 8 ? detail : null; },
    async getPublicListLikeStatus(_user, id) { return id === 8 ? { liked: true, likes: 2 } : null; },
  });
  const visible = await handler(new Request("https://project.supabase.co/api/lists/public/8"));
  const missing = await handler(new Request("https://project.supabase.co/api/lists/public/9"));
  const unauthenticated = await handler(new Request("https://project.supabase.co/api/lists/public/8/like-status"));
  const status = await handler(new Request("https://project.supabase.co/api/lists/public/8/like-status", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const detailBody = await visible.json();
  const statusBody = await status.json();
  if (visible.status !== 200 || missing.status !== 404 || unauthenticated.status !== 401
    || status.status !== 200 || JSON.stringify(detailBody) !== JSON.stringify(detail)
    || JSON.stringify(statusBody) !== JSON.stringify({ liked: true, likes: 2 })
    || [visible, missing, unauthenticated, status].some(response => response.headers.get("Cache-Control") !== "no-store")) {
    throw new Error(`Unexpected public list detail/like-status response: ${JSON.stringify({ detailBody, statusBody })}`);
  }
});

Deno.test("list likes require confirmed auth and return no content", async () => {
  const actions: string[] = [];
  const handler = authHandler({
    async likePublicList(_user, id) { actions.push(`like:${id}`); return id === 8; },
    async unlikePublicList(_user, id) { actions.push(`unlike:${id}`); return id === 8; },
  });
  const unauthenticated = await handler(new Request("https://project.supabase.co/api/lists/8/likes", { method: "POST" }));
  const liked = await handler(new Request("https://project.supabase.co/api/lists/8/likes", {
    method: "POST", headers: { Authorization: "Bearer valid-token" },
  }));
  const unliked = await handler(new Request("https://project.supabase.co/api/lists/8/likes", {
    method: "DELETE", headers: { Authorization: "Bearer valid-token" },
  }));
  const missing = await handler(new Request("https://project.supabase.co/api/lists/9/likes", {
    method: "POST", headers: { Authorization: "Bearer valid-token" },
  }));
  if (unauthenticated.status !== 401 || liked.status !== 204 || unliked.status !== 204
    || missing.status !== 404 || actions.join(",") !== "like:8,unlike:8,like:9") {
    throw new Error(`Unexpected list like responses ${unauthenticated.status}/${liked.status}/${unliked.status}/${missing.status}`);
  }
});

Deno.test("public list endpoints reject unsupported methods and invalid IDs/pages", async () => {
  const handler = handlerWith({
    async getPublicLists(_feed, _tag, page, size) { return { content: [], totalPages: 0, totalElements: 0, number: page }; },
    async getPublicList() { return null; },
  });
  const wrongMethod = await handler(new Request("https://project.supabase.co/api/lists/public", { method: "POST" }));
  const badPage = await handler(new Request("https://project.supabase.co/api/lists/public?page=nope"));
  const badId = await handler(new Request("https://project.supabase.co/api/lists/public/0"));
  if (wrongMethod.status !== 405 || badPage.status !== 400 || badId.status !== 400) {
    throw new Error(`Unexpected public list validation statuses ${wrongMethod.status}/${badPage.status}/${badId.status}`);
  }
});

Deno.test("popular tags keep their array contract, public cache, and size limit", async () => {
  let requestedSize = 0;
  const handler = handlerWith({
    async getPopularTags(size) { requestedSize = size; return [{ id: 2, name: "Sci-Fi", slug: "sci-fi" }]; },
  });
  const response = await handler(new Request("https://project.supabase.co/api/tags/popular?size=99"));
  const body = await response.json();
  if (response.status !== 200 || requestedSize !== 30 || body[0]?.slug !== "sci-fi"
    || response.headers.get("Cache-Control") !== "public, max-age=300, stale-while-revalidate=600") {
    throw new Error(`Unexpected popular tags response: ${JSON.stringify({ requestedSize, body })}`);
  }
});

Deno.test("private list collection endpoints require confirmed auth and preserve Spring paging", async () => {
  const calls: string[] = [];
  const list = { id: 5, name: "Watchlist", description: null, listType: "WATCHLIST" as const, isPublic: false, tags: [] };
  const handler = authHandler({
    async getMyLists() { return [list]; },
    async getMyListsPage(_user, page, size) {
      calls.push(`${page}:${size}`);
      return { content: [list], totalPages: 1, totalElements: 1, number: page };
    },
  });
  const unauthenticated = await handler(new Request("https://project.supabase.co/api/lists/my"));
  const all = await handler(new Request("https://project.supabase.co/api/lists/my", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const page = await handler(new Request("https://project.supabase.co/api/lists/my/page?page=-2&size=0", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const allBody = await all.json();
  const pageBody = await page.json();
  if (unauthenticated.status !== 401 || all.status !== 200 || page.status !== 200
    || JSON.stringify(allBody) !== JSON.stringify([list]) || calls.join(",") !== "0:1"
    || pageBody.number !== 0 || pageBody.totalElements !== 1) {
    throw new Error(`Unexpected private list page responses ${unauthenticated.status}/${all.status}/${page.status}`);
  }
});

Deno.test("custom list creation validates input and ignores privilege fields", async () => {
  let saved: unknown = null;
  const list = { id: 12, name: "Sci-fi", description: "", listType: "CUSTOM" as const, isPublic: true, tags: ["Sci-Fi"] };
  const handler = authHandler({ async createMyList(_user, body) { saved = body; return list; } });
  const empty = await handler(new Request("https://project.supabase.co/api/lists", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Empty", movieIds: [] }),
  }));
  const unconfirmed = await authHandler({
    async createMyList() { throw new Error("Unconfirmed users must not create lists"); },
  }, true, false)(new Request("https://project.supabase.co/api/lists", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Sci-fi", movieIds: [1] }),
  }));
  const created = await handler(new Request("https://project.supabase.co/api/lists", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Sci-fi", description: "", isPublic: true, tags: ["Sci-Fi"], movieIds: [1, 2], userId: 999, listType: "WATCHED" }),
  }));
  const body = await created.json();
  if (empty.status !== 400 || unconfirmed.status !== 401 || created.status !== 200 || JSON.stringify(saved) !== JSON.stringify({
    name: "Sci-fi", description: "", isPublic: true, isRanked: true, tags: ["Sci-Fi"], movieIds: [1, 2],
  }) || body.listType !== "CUSTOM" || body.id !== 12) {
    throw new Error(`Unexpected custom-list creation result: ${JSON.stringify({ saved, body })}`);
  }
});

Deno.test("custom list update/delete preserve owner and system-list guards", async () => {
  const actions: string[] = [];
  const handler = authHandler({
    async updateMyList(_user, id, body) { actions.push(`update:${id}:${body.name ?? "-"}`); return id === 7
      ? { id, name: body.name ?? "My list", description: null, listType: "CUSTOM", isPublic: true, tags: [] }
      : null; },
    async deleteMyList(_user, id) { actions.push(`delete:${id}`); return id === 7; },
  });
  const updated = await handler(new Request("https://project.supabase.co/api/lists/7", {
    method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Renamed", role: "ADMIN", listType: "WATCHED" }),
  }));
  const missing = await handler(new Request("https://project.supabase.co/api/lists/8", {
    method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: "{}",
  }));
  const deleted = await handler(new Request("https://project.supabase.co/api/lists/7", {
    method: "DELETE", headers: { Authorization: "Bearer valid-token" },
  }));
  if (updated.status !== 200 || missing.status !== 404 || deleted.status !== 204
    || actions.join(",") !== "update:7:Renamed,update:8:-,delete:7") {
    throw new Error(`Unexpected custom-list update/delete statuses ${updated.status}/${missing.status}/${deleted.status}`);
  }
});

Deno.test("custom list ranked creation preserves legacy defaults and explicit boolean values", async () => {
  const saved: Array<{ isRanked?: boolean }> = [];
  const handler = authHandler({
    async createMyList(_user, body) {
      saved.push(body);
      return { id: 12, name: body.name, description: body.description, listType: "CUSTOM",
        isPublic: body.isPublic, isRanked: body.isRanked, tags: body.tags };
    },
  });
  for (const [value, expected] of [[undefined, true], [null, true], [false, false], [true, true]] as const) {
    const response = await handler(new Request("https://project.supabase.co/api/lists", {
      method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
      body: JSON.stringify({ name: "My list", movieIds: [1, 2], isRanked: value }),
    }));
    const body = await response.json();
    if (response.status !== 200 || saved.at(-1)?.isRanked !== expected || body.isRanked !== expected) {
      throw new Error(`Unexpected ranked creation contract: ${JSON.stringify({ value, saved, body })}`);
    }
  }
  for (const value of [0, "false", [], {}]) {
    const response = await handler(new Request("https://project.supabase.co/api/lists", {
      method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
      body: JSON.stringify({ name: "My list", movieIds: [1, 2], isRanked: value }),
    }));
    if (response.status !== 400) throw new Error(`Non-boolean ranked creation value was accepted: ${JSON.stringify(value)}`);
  }
  if (saved.length !== 4) throw new Error("Invalid ranked creation inputs reached the repository");
});

Deno.test("custom list ranked updates distinguish omission from false and reject non-booleans", async () => {
  const saved: Array<{ isRanked?: boolean }> = [];
  const handler = authHandler({
    async updateMyList(_user, id, body) {
      saved.push(body);
      return { id, name: "My list", description: null, listType: "CUSTOM",
        isPublic: true, isRanked: body.isRanked ?? true, tags: [] };
    },
  });
  for (const value of [undefined, null, false, true]) {
    const response = await handler(new Request("https://project.supabase.co/api/lists/7", {
      method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
      body: JSON.stringify({ isRanked: value, role: "ADMIN", userId: 999, listType: "WATCHED" }),
    }));
    const expected = value == null ? {} : { isRanked: value };
    const body = await response.json();
    if (response.status !== 200 || JSON.stringify(saved.at(-1)) !== JSON.stringify(expected)
      || body.isRanked !== (value ?? true)) {
      throw new Error(`Unexpected ranked update contract: ${JSON.stringify({ value, saved, body })}`);
    }
  }
  for (const value of [0, "false", [], {}]) {
    const response = await handler(new Request("https://project.supabase.co/api/lists/7", {
      method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
      body: JSON.stringify({ isRanked: value }),
    }));
    if (response.status !== 400) throw new Error(`Non-boolean ranked update value was accepted: ${JSON.stringify(value)}`);
  }
  if (saved.length !== 4) throw new Error("Invalid ranked update inputs reached the repository");
});

Deno.test("list item add/remove/reorder routes validate IDs and preserve nonempty custom lists", async () => {
  const actions: string[] = [];
  const handler = authHandler({
    async getMyListItems(_user, id) { return id === 4 ? [{ id: 17, position: 1, movie: {
      id: 22, title: "Arrival", releaseDate: null, rating: null, photoUrl: null,
    } }] : null; },
    async addMovieToMyList(_user, listId, movieId, position) { actions.push(`add:${listId}:${movieId}:${position}`); return "OK"; },
    async removeMovieFromMyList(_user, listId, movieId) { actions.push(`remove:${listId}:${movieId}`); return "LAST_MOVIE"; },
    async reorderMyListItems(_user, listId, ids) { actions.push(`reorder:${listId}:${ids.join("-")}`); return "OK"; },
  });
  const items = await handler(new Request("https://project.supabase.co/api/lists/4/items", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const added = await handler(new Request("https://project.supabase.co/api/lists/4/movies", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ movieId: 22 }),
  }));
  const removed = await handler(new Request("https://project.supabase.co/api/lists/4/movies/22", {
    method: "DELETE", headers: { Authorization: "Bearer valid-token" },
  }));
  const reordered = await handler(new Request("https://project.supabase.co/api/lists/4/items/reorder", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ orderedItemIds: [17] }),
  }));
  const emptyOrder = await handler(new Request("https://project.supabase.co/api/lists/4/items/reorder", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ orderedItemIds: [] }),
  }));
  if (items.status !== 200 || added.status !== 200 || removed.status !== 400 || reordered.status !== 200
    || emptyOrder.status !== 400 || actions.join(",") !== "add:4:22:null,remove:4:22,reorder:4:17") {
    throw new Error(`Unexpected list item routes: ${items.status}/${added.status}/${removed.status}/${reordered.status}/${emptyOrder.status}`);
  }
});

Deno.test("movie flag endpoints persist only allowlisted user actions", async () => {
  const actions: string[] = [];
  const handler = authHandler({
    async setMyMovieFlag(_user, movieId, flag) { actions.push(`add:${movieId}:${flag}`); },
    async deleteMyMovieFlag(_user, movieId, flag) { actions.push(`remove:${movieId}:${flag}`); },
  });
  const added = await handler(new Request("https://project.supabase.co/api/movies/18/favorite", {
    method: "POST", headers: { Authorization: "Bearer valid-token" },
  }));
  const removed = await handler(new Request("https://project.supabase.co/api/movies/18/favorite", {
    method: "DELETE", headers: { Authorization: "Bearer valid-token" },
  }));
  if (added.status !== 200 || removed.status !== 204 || actions.join(",") !== "add:18:favorite,remove:18:favorite") {
    throw new Error(`Unexpected movie flag action results: ${actions.join(",")}`);
  }
  const missingMovieHandler = authHandler({
    async setMyMovieFlag() { throw new RewindApiError(400, "Movie not found"); },
  });
  const missingMovie = await missingMovieHandler(new Request("https://project.supabase.co/api/movies/999/watched", {
    method: "POST", headers: { Authorization: "Bearer valid-token" },
  }));
  if (missingMovie.status !== 400) throw new Error(`Expected missing movie status 400, got ${missingMovie.status}`);
});

Deno.test("movie details include private flags for a verified user and are not cached", async () => {
  const handler = authHandler({
    async getMovieDetails(id) {
      return {
        id, imdbId: null, tmdbId: null, originalLanguage: null, title: "Example", durationMinutes: null,
        releaseDate: null, ageRating: null, rating: null, shortPlot: null, photoUrl: null,
        backdropUrl: null, trailerUrl: null, genres: [], directors: [], producers: [], actors: [],
        writers: [], externalRatings: [], similarMovies: [], myFlags: null,
      };
    },
    async getMyMovieStatus() { return { inWatchlist: true, watched: true, favorite: false, myRating: null }; },
  });
  const response = await handler(new Request("https://project.supabase.co/api/movies/18/details", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const body = await response.json();
  if (response.status !== 200 || response.headers.get("Cache-Control") !== "no-store"
    || body.myFlags?.watchlist !== true || body.myFlags?.watched !== true || body.myFlags?.favorites !== false) {
    throw new Error(`Unexpected authenticated details response: ${JSON.stringify(body)}`);
  }
});

Deno.test("PUT /api/movies/:id/rating accepts only integer values from 1 to 5", async () => {
  let saved: number | null = null;
  const handler = authHandler({ async setMyRating(_user, _movieId, rating) { saved = rating; } });
  const invalid = await handler(new Request("https://project.supabase.co/api/movies/7/rating", {
    method: "PUT",
    headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ rating: 5.5 }),
  }));
  if (invalid.status !== 400 || saved !== null) throw new Error("Invalid rating was not rejected");
  const valid = await handler(new Request("https://project.supabase.co/api/movies/7/rating", {
    method: "PUT",
    headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ rating: 5 }),
  }));
  if (valid.status !== 200 || saved !== 5) throw new Error("Valid rating did not reach the repository");

  const missingMovieHandler = authHandler({
    async setMyRating() { throw new RewindApiError(400, "Movie not found"); },
  });
  const missingMovie = await missingMovieHandler(new Request("https://project.supabase.co/api/movies/999/rating", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ rating: 5 }),
  }));
  if (missingMovie.status !== 400) throw new Error(`Expected missing movie rating status 400, got ${missingMovie.status}`);
});

Deno.test("GET /api/genres returns the existing array contract and accepts the Pages origin", async () => {
  const handler = handlerWith({
    async listGenres() {
      return [
        { id: 17, name: "Drama", tmdbId: 18 },
        { id: 4, name: "Comedy", tmdbId: null },
      ];
    },
  });

  const response = await handler(new Request("https://project.supabase.co/api/genres", {
    headers: { Origin: pagesOrigin },
  }));

  if (response.status !== 200) throw new Error(`Expected 200, got ${response.status}`);
  if (response.headers.get("Access-Control-Allow-Origin") !== pagesOrigin) {
    throw new Error("The GitHub Pages origin was not allowed");
  }
  if (response.headers.get("Cache-Control") !== "public, max-age=300, stale-while-revalidate=600") {
    throw new Error("Successful public catalogue responses should use the short shared cache policy");
  }
  const body = await response.json();
  if (JSON.stringify(body) !== JSON.stringify([
    { id: 17, name: "Drama", tmdbId: 18 },
    { id: 4, name: "Comedy", tmdbId: null },
  ])) {
    throw new Error(`Unexpected genre response: ${JSON.stringify(body)}`);
  }
});

Deno.test("OPTIONS preflight allows only the headers used by the frontend", async () => {
  const handler = handlerWith({ async listGenres() { return []; } });
  const response = await handler(new Request("https://project.supabase.co/api/genres", {
    method: "OPTIONS",
    headers: { Origin: pagesOrigin },
  }));

  if (response.status !== 204) throw new Error(`Expected 204, got ${response.status}`);
  if (response.headers.get("Access-Control-Allow-Methods") !== "GET, POST, PUT, PATCH, DELETE, OPTIONS") {
    throw new Error("Unexpected CORS methods");
  }
  if (response.headers.get("Access-Control-Allow-Credentials")) {
    throw new Error("The public route must not enable cross-origin cookies");
  }
});

Deno.test("a foreign browser origin is rejected", async () => {
  const handler = handlerWith({ async listGenres() { return []; } });
  const response = await handler(new Request("https://project.supabase.co/api/genres", {
    headers: { Origin: "https://example.invalid" },
  }));

  if (response.status !== 403) throw new Error(`Expected 403, got ${response.status}`);
});

Deno.test("the public function prefix and direct local path both route", async () => {
  let calls = 0;
  const handler = handlerWith({
    async listGenres() {
      calls += 1;
      return [];
    },
  });

  const functionUrl = await handler(new Request(
    "https://project.supabase.co/functions/v1/rewind-api/api/genres",
  ));
  const directUrl = await handler(new Request("http://localhost:8000/api/genres"));

  if (functionUrl.status !== 200 || directUrl.status !== 200 || calls !== 2) {
    throw new Error("Both API path forms must reach the existing endpoint");
  }
});

Deno.test("unknown routes stay closed and unsupported methods return 405", async () => {
  const handler = handlerWith({ async listGenres() { return []; } });
  const unknown = await handler(new Request("http://localhost:8000/api/admin/unknown"));
  const wrongMethod = await handler(new Request("http://localhost:8000/api/genres", {
    method: "POST",
  }));

  if (unknown.status !== 404) throw new Error(`Expected 404, got ${unknown.status}`);
  if (wrongMethod.status !== 405) throw new Error(`Expected 405, got ${wrongMethod.status}`);
  if (unknown.headers.get("Cache-Control") !== "no-store" || wrongMethod.headers.get("Cache-Control") !== "no-store") {
    throw new Error("Error responses must not be cached");
  }
});

Deno.test("catalogue backend failures stay uncached", async () => {
  const handler = handlerWith({ async listGenres() { throw new Error("database unavailable"); } });
  const response = await handler(new Request("https://project.supabase.co/api/genres", {
    headers: { Origin: pagesOrigin },
  }));
  if (response.status !== 500 || response.headers.get("Cache-Control") !== "no-store") {
    throw new Error("A failed catalogue query must return an uncached 500 response");
  }
});

Deno.test("movie search keeps the paginated API response and clamps page size", async () => {
  const receivedRatings: (number | null)[] = [];
  const handler = handlerWith({
    async searchMovies(params) {
      if (params.q !== "Example" || params.size !== 50) throw new Error("Unexpected search filters");
      receivedRatings.push(params.minRating);
      return {
        content: [{ id: 12, title: params.q ?? "Example", releaseDate: "2024-01-01", rating: 4.5, photoUrl: null }],
        totalPages: 1,
        totalElements: 1,
        number: params.page,
      };
    },
  });
  for (const minRating of [0, 5, 7.5, 10]) {
    const response = await handler(new Request(`https://project.supabase.co/functions/v1/rewind-api/api/movies/search?q=Example&page=2&size=500&minRating=${minRating}`));
    if (response.status !== 200) throw new Error(`Expected 200 for minRating=${minRating}, got ${response.status}`);
    const body = await response.json();
    if (body.content[0].title !== "Example" || body.number !== 2 || body.totalElements !== 1) {
      throw new Error(`Unexpected page response: ${JSON.stringify(body)}`);
    }
  }
  if (receivedRatings.join(",") !== "0,5,7.5,10") throw new Error("The repository must receive the original rating thresholds");
});

Deno.test("global search preserves all result groups, language and size cap", async () => {
  let received: [string, string, number] | null = null;
  const expected = {
    films: { content: [], totalPages: 0, totalElements: 0, number: 0 },
    users: { content: [], totalPages: 0, totalElements: 0, number: 0 },
    lists: { content: [], totalPages: 0, totalElements: 0, number: 0 },
    tags: [], people: [],
    reviews: { content: [], totalPages: 0, totalElements: 0, number: 0 },
    journal: { content: [], totalPages: 0, totalElements: 0, number: 0 },
  };
  const handler = handlerWith({
    async searchGlobal(query, language, size) { received = [query, language, size]; return expected; },
  });
  const response = await handler(new Request("https://project.supabase.co/api/search/global?q=%20Arrival%20&language=en&size=99"));
  const body = await response.json();
  if (response.status !== 200 || JSON.stringify(received) !== JSON.stringify(["Arrival", "en", 12])
    || JSON.stringify(body) !== JSON.stringify(expected)
    || response.headers.get("Cache-Control") !== "public, max-age=60, stale-while-revalidate=120") {
    throw new Error(`Unexpected global search result: ${JSON.stringify({ status: response.status, received, body })}`);
  }
});

Deno.test("global search rejects missing/oversized queries and unsupported methods", async () => {
  const handler = handlerWith({ async searchGlobal() {
    return { films: { content: [], totalPages: 0, totalElements: 0, number: 0 }, users: { content: [], totalPages: 0, totalElements: 0, number: 0 },
      lists: { content: [], totalPages: 0, totalElements: 0, number: 0 }, tags: [], people: [],
      reviews: { content: [], totalPages: 0, totalElements: 0, number: 0 }, journal: { content: [], totalPages: 0, totalElements: 0, number: 0 } };
  } });
  const missing = await handler(new Request("https://project.supabase.co/api/search/global"));
  const oversized = await handler(new Request(`https://project.supabase.co/api/search/global?q=${"x".repeat(201)}`));
  const wrongMethod = await handler(new Request("https://project.supabase.co/api/search/global?q=test", { method: "POST" }));
  if (missing.status !== 400 || oversized.status !== 400 || wrongMethod.status !== 405) {
    throw new Error(`Unexpected global search validation: ${missing.status}/${oversized.status}/${wrongMethod.status}`);
  }
});

Deno.test("movie search rejects malformed numeric filters", async () => {
  const handler = handlerWith({});
  for (const url of [
    "https://project.supabase.co/api/movies/search?genreId=abc",
    "https://project.supabase.co/api/movies/search?year=1800",
    "https://project.supabase.co/api/movies/search?year=2200",
    "https://project.supabase.co/api/movies/search?minRating=10.1",
    "https://project.supabase.co/api/movies/search?minRating=-1",
  ]) {
    const response = await handler(new Request(url));
    if (response.status !== 400) throw new Error(`Expected 400 for ${url}, got ${response.status}`);
  }
});

Deno.test("movie search bounds query length and page offsets before database access", async () => {
  let calls = 0;
  const handler = handlerWith({
    async searchMovies() {
      calls += 1;
      return { content: [], totalPages: 0, totalElements: 0, number: 0 };
    },
  });
  for (const url of [
    `https://project.supabase.co/api/movies/search?q=${"x".repeat(101)}`,
    "https://project.supabase.co/api/movies/search?page=101",
    "https://project.supabase.co/api/movies/search?page=-1",
    "https://project.supabase.co/api/movies/search?page=not-a-number",
  ]) {
    const response = await handler(new Request(url));
    if (response.status !== 400) throw new Error(`Expected 400 for ${url}, got ${response.status}`);
  }
  if (calls !== 0) throw new Error("Invalid searches must not reach the repository");
});

Deno.test("movie detail returns the public fields and null user flags", async () => {
  const handler = handlerWith({
    async getMovieDetails(id) {
      return {
        id, imdbId: null, tmdbId: null, originalLanguage: "uk", title: "Comedy Film", durationMinutes: null,
        releaseDate: "2024-01-10", ageRating: null, rating: 4.5, shortPlot: null,
        photoUrl: "https://example.invalid/poster.jpg", backdropUrl: null, trailerUrl: null,
        genres: [{ id: 4, name: "Comedy" }], directors: [], producers: [{ id: 8, name: "Producer One", photoUrl: null }], actors: [],
        writers: [], externalRatings: [], similarMovies: [], myFlags: null,
      };
    },
  });
  const response = await handler(new Request("https://project.supabase.co/functions/v1/rewind-api/api/movies/101/details"));
  if (response.status !== 200) throw new Error(`Expected 200, got ${response.status}`);
  const body = await response.json();
  if (body.id !== 101 || body.title !== "Comedy Film" || body.originalLanguage !== "uk" || body.myFlags !== null || body.genres[0].name !== "Comedy"
    || body.producers[0]?.id !== 8 || body.producers[0]?.name !== "Producer One") {
    throw new Error(`Unexpected movie detail response: ${JSON.stringify(body)}`);
  }
});

Deno.test("actor, director, and producer filmography routes return catalog-only data", async () => {
  const handler = handlerWith({
    async getPersonFilmography(type, id, genreId, sort) {
      if (id !== 383 || genreId !== 17 || sort !== "title") throw new Error("Unexpected filters");
      return {
        id,
        name: "Example Person",
        photoUrl: null,
        type,
        films: [{ id: 33, title: "Send Help", releaseDate: "2026-01-30", rating: 4.8, photoUrl: null, characterName: type === "ACTOR" ? "Character" : null }],
      };
    },
  });
  for (const [path, type] of [["actors", "ACTOR"], ["directors", "DIRECTOR"], ["producers", "PRODUCER"]] as const) {
    const response = await handler(new Request(`https://project.supabase.co/functions/v1/rewind-api/api/${path}/383?genreId=17&sort=title`));
    const body = await response.json();
    if (response.status !== 200 || body.type !== type || body.films[0].id !== 33) {
      throw new Error(`Unexpected ${path} response: ${JSON.stringify(body)}`);
    }
  }
});

Deno.test("people search supports actor and producer filters and returns paged results", async () => {
  const handler = handlerWith({
    async searchPeople(params) {
      if (params.q !== "Rachel McAdams" || (params.type !== "ACTOR" && params.type !== "PRODUCER") || params.page !== 1 || params.size !== 7) {
        throw new Error("Unexpected people search filters");
      }
      return {
        content: [{ id: 286, name: "Rachel McAdams", photoUrl: null, type: params.type, filmCount: 1 }],
        totalPages: 2,
        totalElements: 8,
        number: params.page,
      };
    },
  });
  for (const [queryType, responseType] of [["actor", "ACTOR"], ["producer", "PRODUCER"]] as const) {
    const response = await handler(new Request(`https://project.supabase.co/functions/v1/rewind-api/api/people/search?type=${queryType}&q=Rachel%20McAdams&page=1&size=7`));
    const body = await response.json();
    if (response.status !== 200 || body.content[0].name !== "Rachel McAdams" || body.content[0].type !== responseType || body.number !== 1
      || body.totalElements !== 8 || response.headers.get("Cache-Control") !== "public, max-age=300, stale-while-revalidate=600") {
      throw new Error(`Unexpected ${queryType} search response: ${JSON.stringify(body)}`);
    }
  }
});

Deno.test("people search supports paged published writer credits", async () => {
  let requested: { q: string | null; type: string; page: number; size: number } | null = null;
  const handler = handlerWith({
    async searchPeople(params) {
      requested = params;
      return {
        content: [{ id: 1293082, name: "Kim Byung-woo", photoUrl: null, type: "WRITER", filmCount: 2 }],
        totalPages: 3,
        totalElements: 15,
        number: params.page,
      };
    },
  });
  const response = await handler(new Request(
    "https://project.supabase.co/functions/v1/rewind-api/api/people/search?type=writer&page=1&size=7",
  ));
  const body = await response.json();
  if (response.status !== 200 || JSON.stringify(requested) !== JSON.stringify({ q: null, type: "WRITER", page: 1, size: 7 })
    || body.content[0]?.id !== 1293082 || body.content[0]?.type !== "WRITER" || body.number !== 1
    || body.totalElements !== 15 || response.headers.get("Cache-Control") !== "public, max-age=300, stale-while-revalidate=600") {
    throw new Error(`Unexpected writer search response: ${JSON.stringify({ status: response.status, body, requested })}`);
  }
});

Deno.test("person filmography rejects unknown types and invalid IDs/filters", async () => {
  const handler = handlerWith({});
  for (const [url, expected] of [
    ["http://localhost:8000/api/actors/nope", 400],
    ["http://localhost:8000/api/directors/1?genreId=bad", 400],
    ["http://localhost:8000/api/people/search?type=crew", 400],
    ["http://localhost:8000/api/people/search?page=101", 400],
    [`http://localhost:8000/api/people/search?q=${"x".repeat(101)}`, 400],
    ["http://localhost:8000/api/producers/nope", 400],
  ] as const) {
    const response = await handler(new Request(url));
    if (response.status !== expected) throw new Error(`Expected ${expected} for ${url}, got ${response.status}`);
  }
});

Deno.test("movie review reads preserve Spring paging and my-review no-content contract", async () => {
  let requested: [number, number, number] | null = null;
  const review = { id: 8, userId: 42, username: "cinephile", userAvatarUrl: null, content: "Great", rating: 5, createdAt: "2026-11-09T12:00:00Z" };
  const handler = authHandler({
    async getMovieReviews(movieId, page, size) {
      requested = [movieId, page, size];
      return { content: [review], totalPages: 1, totalElements: 1, number: page };
    },
    async getMyMovieReview() { return null; },
  });
  const page = await handler(new Request("https://project.supabase.co/api/movies/7/reviews?page=2&size=500"));
  const body = await page.json();
  if (page.status !== 200 || JSON.stringify(requested) !== JSON.stringify([7, 2, 50])
    || body.content[0].userAvatarUrl !== null || body.number !== 2) throw new Error("Movie review page contract changed");
  const mine = await handler(new Request("https://project.supabase.co/api/movies/7/reviews/me", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  if (mine.status !== 204) throw new Error(`Expected 204 for a missing personal review, got ${mine.status}`);
});

Deno.test("review creation validates content/rating and ignores client identity fields", async () => {
  let received: [number, string, number] | null = null;
  const review = { id: 8, userId: 42, username: "cinephile", userAvatarUrl: null, content: "Great", rating: 5, createdAt: "2026-11-09T12:00:00Z" };
  const handler = authHandler({
    async createReview(_user, movieId, content, rating) { received = [movieId, content, rating]; return review; },
  });
  for (const body of [{ content: "  \n", rating: 5 }, { content: "ok", rating: 6 }, { content: "ok", rating: 3.5 }]) {
    const response = await handler(new Request("https://project.supabase.co/api/movies/7/reviews", {
      method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify(body),
    }));
    if (response.status !== 400) throw new Error(`Expected invalid review rejection, got ${response.status}`);
  }
  const response = await handler(new Request("https://project.supabase.co/api/movies/7/reviews", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ content: "Great", rating: 5, userId: 1, role: "ADMIN", movieId: 99 }),
  }));
  if (response.status !== 200 || JSON.stringify(received) !== JSON.stringify([7, "Great", 5])) {
    throw new Error("Review creation accepted client-controlled identity or lost request fields");
  }
});

Deno.test("review update/delete require confirmed identity and preserve ownership result", async () => {
  let updateCalled = false;
  let deleteCalled = false;
  const review = { id: 8, userId: 42, username: "cinephile", userAvatarUrl: null, content: "edited", rating: null, createdAt: "2026-11-09T12:00:00Z" };
  const handler = authHandler({
    async updateMyReview(_user, id, update) {
      updateCalled = id === 8 && update.content === "edited" && update.rating === 4;
      return review;
    },
    async deleteMyReview(_user, id) { deleteCalled = id === 8; return true; },
  });
  const denied = await authHandler({}, true, false)(new Request("https://project.supabase.co/api/reviews/8", {
    method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ content: "edited" }),
  }));
  if (denied.status !== 401 || updateCalled) throw new Error("Unconfirmed account reached review mutation");
  const invalid = await handler(new Request("https://project.supabase.co/api/reviews/8", {
    method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ content: "  " }),
  }));
  if (invalid.status !== 400 || updateCalled) throw new Error("Whitespace-only review update reached the repository");
  const valid = await handler(new Request("https://project.supabase.co/api/reviews/8", {
    method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ content: "edited", rating: 4, userId: 99 }),
  }));
  const deleted = await handler(new Request("https://project.supabase.co/api/reviews/8", {
    method: "DELETE", headers: { Authorization: "Bearer valid-token" },
  }));
  if (valid.status !== 200 || !updateCalled || deleted.status !== 204 || !deleteCalled) throw new Error("Review ownership flow failed");
});

Deno.test("review details and comments keep visible-page contract and comment text validation", async () => {
  let commentText: string | null = null;
  const details = {
    id: 8, content: "Great", rating: 5, createdAt: "2026-11-09T12:00:00Z",
    author: { id: 42, username: "cinephile", displayName: "Cinephile", avatarUrl: null },
    movie: { id: 7, title: "Film", releaseDate: null, durationMinutes: null, ageRating: null, photoUrl: null, backdropUrl: null, trailerUrl: null },
    likes: 0, likedBy: [],
  };
  const comment = { id: 9, reviewId: 8, userId: 42, username: "cinephile", userAvatarUrl: null, text: "hello", createdAt: "2026-11-09T12:00:00Z", updatedAt: "2026-11-09T12:00:00Z" };
  const handler = authHandler({
    async getReviewDetails() { return details; },
    async getReviewComments(_reviewId, page, size) { return { content: [comment], totalPages: 1, totalElements: 1, number: page + size - 20 }; },
    async createReviewComment(_user, _reviewId, text) { commentText = text; return comment; },
  });
  const detail = await handler(new Request("https://project.supabase.co/api/reviews/8"));
  const page = await handler(new Request("https://project.supabase.co/api/reviews/8/comments?page=1&size=19"));
  const invalid = await handler(new Request("https://project.supabase.co/api/reviews/8/comments", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ text: "  " }),
  }));
  const created = await handler(new Request("https://project.supabase.co/api/reviews/8/comments", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ text: "hello", userId: 1 }),
  }));
  if (detail.status !== 200 || (await detail.json()).movie.id !== 7 || page.status !== 200
    || (await page.json()).content[0].text !== "hello" || invalid.status !== 400
    || created.status !== 200 || commentText !== "hello") throw new Error("Review detail/comment contract changed");
});

Deno.test("comment update/delete preserve owner and admin authorization decisions", async () => {
  let updated = false;
  const comment = { id: 9, reviewId: 8, userId: 42, username: "cinephile", userAvatarUrl: null, text: "edited", createdAt: "2026-11-09T12:00:00Z", updatedAt: "2026-11-09T12:01:00Z" };
  const handler = authHandler({
    async updateReviewComment(_user, id, text) { updated = id === 9 && text === "edited"; return comment; },
    async deleteReviewComment(_user, id) { return id === 9 ? "FORBIDDEN" : "NOT_FOUND"; },
  });
  const patchResponse = await handler(new Request("https://project.supabase.co/api/comments/9", {
    method: "PATCH", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ text: "edited" }),
  }));
  const denied = await handler(new Request("https://project.supabase.co/api/comments/9", {
    method: "DELETE", headers: { Authorization: "Bearer valid-token" },
  }));
  if (patchResponse.status !== 200 || !updated || denied.status !== 403) throw new Error("Comment permission contract changed");
});

Deno.test("review likes expose public counts and require confirmed auth for mutations/status", async () => {
  let liked = false;
  const handler = authHandler({
    async getReviewLikes() { return 6; },
    async getReviewLikeStatus() { return { liked: true, likes: 6 }; },
    async likeReview() { liked = true; return true; },
    async unlikeReview() { return false; },
  });
  const count = await handler(new Request("https://project.supabase.co/api/reviews/8/likes"));
  const status = await handler(new Request("https://project.supabase.co/api/reviews/8/like-status", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const like = await handler(new Request("https://project.supabase.co/api/reviews/8/likes", {
    method: "POST", headers: { Authorization: "Bearer valid-token" },
  }));
  const unlike = await handler(new Request("https://project.supabase.co/api/reviews/8/likes", {
    method: "DELETE", headers: { Authorization: "Bearer valid-token" },
  }));
  const denied = await authHandler({}, true, false)(new Request("https://project.supabase.co/api/reviews/8/likes", { method: "POST" }));
  if (count.status !== 200 || await count.json() !== 6 || status.status !== 200 || !(await status.json()).liked
    || like.status !== 204 || !liked || unlike.status !== 404 || denied.status !== 401) {
    throw new Error("Review like response or authorization contract changed");
  }
});

Deno.test("public social profile routes preserve Spring response shapes and page limits", async () => {
  const requested: unknown[] = [];
  const profile = {
    id: 7, username: "filmfan", displayName: "Film Fan", avatarUrl: null, bio: "Film fan.", hq: false,
    stats: { ratings: 2, reviews: 1, watched: 1, watchlist: 0, favorites: 0 },
    ratingDistribution: [{ rating: 5, count: 2 }], socialLinks: [], lists: [], recentReviews: [],
  };
  const handler = handlerWith({
    async getPublicProfile(id) { requested.push(["profile", id]); return profile; },
    async getPublicProfileCollection(id, collection, page, size) {
      requested.push(["collection", id, collection, page, size]);
      return { content: [], totalPages: 0, totalElements: 0, number: page };
    },
    async getPublicProfileLikedLists(id, page, size) {
      requested.push(["liked-lists", id, page, size]);
      return { content: [], totalPages: 0, totalElements: 0, number: page };
    },
    async getFollowers(id, page, size) {
      requested.push(["followers", id, page, size]);
      return { content: [], totalPages: 0, totalElements: 0, number: page };
    },
  });
  const publicProfile = await handler(new Request("https://project.supabase.co/api/users/7/profile"));
  const collection = await handler(new Request("https://project.supabase.co/api/users/7/collections/watched?page=2&size=999"));
  const likedLists = await handler(new Request("https://project.supabase.co/api/users/7/collections/liked-lists?page=1&size=999"));
  const followers = await handler(new Request("https://project.supabase.co/api/users/7/followers?page=-2&size=8"));
  const publicProfileBody = await publicProfile.json();
  if (publicProfile.status !== 200 || publicProfileBody.stats.reviews !== 1 || publicProfileBody.bio !== "Film fan."
    || collection.status !== 200 || likedLists.status !== 200 || followers.status !== 200
    || JSON.stringify(requested) !== JSON.stringify([["profile", 7], ["collection", 7, "watched", 2, 50], ["liked-lists", 7, 1, 50], ["followers", 7, 0, 8]])) {
    throw new Error(`Public profile route or pagination contract changed: ${JSON.stringify(requested)}`);
  }
});

Deno.test("public network search forwards a trimmed term and rejects oversized searches", async () => {
  const calls: unknown[] = [];
  const pageResult = { content: [], totalPages: 0, totalElements: 0, number: 0 };
  const handler = handlerWith({
    async getFollowers(id, page, size, query) { calls.push(["followers", id, page, size, query]); return pageResult; },
    async getFollowing(id, page, size, query) { calls.push(["following", id, page, size, query]); return pageResult; },
  });
  const base = "https://project.supabase.co/api/users/7";
  const followers = await handler(new Request(`${base}/followers?q=%20Reel%25_%20&size=16`));
  const following = await handler(new Request(`${base}/following?q=Emma&page=1&size=16`));
  const rejected = await handler(new Request(`${base}/following?q=${"a".repeat(81)}`));
  if (followers.status !== 200 || following.status !== 200 || rejected.status !== 400
    || JSON.stringify(calls) !== JSON.stringify([["followers", 7, 0, 16, "Reel%_"], ["following", 7, 1, 16, "Emma"]])) {
    throw new Error(`Network search contract changed: ${JSON.stringify(calls)}`);
  }
});

Deno.test("follow and activity routes require confirmed identity and preserve idempotent statuses", async () => {
  const calls: unknown[] = [];
  const handler = authHandler({
    async getFollowStatus(_user, id) { calls.push(["status", id]); return { following: true, followers: 3, followingCount: 4 }; },
    async setFollow(_user, id, following) { calls.push(["follow", id, following]); return true; },
    async getFollowingActivity(_user, page, size) { calls.push(["feed", page, size]); return { content: [], totalPages: 0, totalElements: 0, number: page }; },
  });
  const denied = await authHandler({ async setFollow() { throw new Error("must not run"); } }, true, false)(new Request("https://project.supabase.co/api/users/7/follow", { method: "POST" }));
  const status = await handler(new Request("https://project.supabase.co/api/users/7/follow-status", { headers: { Authorization: "Bearer valid-token" } }));
  const followed = await handler(new Request("https://project.supabase.co/api/users/7/follow", { method: "POST", headers: { Authorization: "Bearer valid-token" } }));
  const unfollowed = await handler(new Request("https://project.supabase.co/api/users/7/follow", { method: "DELETE", headers: { Authorization: "Bearer valid-token" } }));
  const feed = await handler(new Request("https://project.supabase.co/api/activity/following?page=3&size=70", { headers: { Authorization: "Bearer valid-token" } }));
  if (denied.status !== 401 || status.status !== 200 || !(await status.json()).following
    || followed.status !== 204 || unfollowed.status !== 204 || feed.status !== 200
    || JSON.stringify(calls) !== JSON.stringify([["status", 7], ["follow", 7, true], ["follow", 7, false], ["feed", 3, 50]])) {
    throw new Error(`Follow authorization or response contract changed: ${JSON.stringify(calls)}`);
  }
});

Deno.test("block routes preserve the other user's block when removing the viewer's block", async () => {
  const calls: unknown[] = [];
  const handler = authHandler({
    async getBlockStatus(_user, id) { calls.push(["status", id]); return { blocked: true, blockedByViewer: false }; },
    async setBlock(_user, id, blocked) { calls.push(["block", id, blocked]); return { blocked: true, blockedByViewer: blocked }; },
    async setFollow() { throw new RewindApiError(403, "User interaction is blocked"); },
  });
  const denied = await authHandler({})(new Request("https://project.supabase.co/api/users/7/block-status"));
  const status = await handler(new Request("https://project.supabase.co/api/users/7/block-status", { headers: { Authorization: "Bearer valid-token" } }));
  const blocked = await handler(new Request("https://project.supabase.co/api/users/7/block", { method: "POST", headers: { Authorization: "Bearer valid-token" } }));
  const unblocked = await handler(new Request("https://project.supabase.co/api/users/7/block", { method: "DELETE", headers: { Authorization: "Bearer valid-token" } }));
  const follow = await handler(new Request("https://project.supabase.co/api/users/7/follow", { method: "POST", headers: { Authorization: "Bearer valid-token" } }));
  const remoteBlock = { blocked: true, blockedByViewer: false };
  if (denied.status !== 401 || status.status !== 200 || JSON.stringify(await status.json()) !== JSON.stringify(remoteBlock)
    || blocked.status !== 200 || JSON.stringify(await blocked.json()) !== JSON.stringify({ blocked: true, blockedByViewer: true })
    || unblocked.status !== 200 || JSON.stringify(await unblocked.json()) !== JSON.stringify(remoteBlock)
    || follow.status !== 403
    || JSON.stringify(calls) !== JSON.stringify([["status", 7], ["block", 7, true], ["block", 7, false]])) {
    throw new Error(`Block status or interaction guard changed: ${JSON.stringify(calls)}`);
  }
});

Deno.test("profile social links require confirmation and validate allowlisted URLs/platforms", async () => {
  let saved: unknown = null;
  const handler = authHandler({
    async getMySocialLinks() { return [{ platform: "website", url: "https://example.test" }]; },
    async updateMySocialLinks(_user, links) { saved = links; return links; },
  });
  const get = await handler(new Request("https://project.supabase.co/api/profile/me/social-links", { headers: { Authorization: "Bearer valid-token" } }));
  const invalid = await handler(new Request("https://project.supabase.co/api/profile/me/social-links", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify([{ platform: "instagram", url: "javascript:alert(1)" }]),
  }));
  const duplicate = await handler(new Request("https://project.supabase.co/api/profile/me/social-links", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify([{ platform: "website", url: "https://a.test" }, { platform: " WEBSITE ", url: "https://b.test" }]),
  }));
  const update = await handler(new Request("https://project.supabase.co/api/profile/me/social-links", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify([{ platform: " Website ", url: "https://example.test/profile" }, { platform: " X ", url: "https://x.com/example" }]),
  }));
  const expected = [{ platform: "website", url: "https://example.test/profile" }, { platform: "x", url: "https://x.com/example" }];
  if (get.status !== 200 || (await get.json())[0].platform !== "website" || invalid.status !== 400 || duplicate.status !== 400
    || update.status !== 200 || JSON.stringify(saved) !== JSON.stringify(expected) || JSON.stringify(await update.json()) !== JSON.stringify(expected)) {
    throw new Error("Profile social link validation or response contract changed");
  }
});

Deno.test("notification reads, preferences, and mark-read actions preserve recipient ownership", async () => {
  const calls: unknown[] = [];
  const item = { id: 5, type: "FOLLOW" as const, createdAt: "2026-11-09T12:00:00Z", readAt: null, announcement: null,
    actor: { id: 7, username: "filmfan", displayName: null, avatarUrl: null }, relatedUserId: 7, reviewId: null };
  const handler = authHandler({
    async getNotifications(_user, page, size) { calls.push(["page", page, size]); return { content: [item], totalPages: 1, totalElements: 1, number: page }; },
    async getUnreadNotificationCount() { return 1; },
    async markNotificationRead(_user, id) { calls.push(["read", id]); return id === 5; },
    async markAllNotificationsRead() { calls.push(["all"]); },
    async getNotificationPreferences() { return { followsEnabled: true, reviewLikesEnabled: true }; },
    async updateNotificationPreferences(_user, preferences) { calls.push(["preferences", preferences.followsEnabled, preferences.reviewLikesEnabled]); return preferences; },
  });
  const page = await handler(new Request("https://project.supabase.co/api/notifications?page=2&size=80", { headers: { Authorization: "Bearer valid-token" } }));
  const unread = await handler(new Request("https://project.supabase.co/api/notifications/unread-count", { headers: { Authorization: "Bearer valid-token" } }));
  const read = await handler(new Request("https://project.supabase.co/api/notifications/5/read", { method: "POST", headers: { Authorization: "Bearer valid-token" } }));
  const foreignRead = await handler(new Request("https://project.supabase.co/api/notifications/9/read", { method: "POST", headers: { Authorization: "Bearer valid-token" } }));
  const prefs = await handler(new Request("https://project.supabase.co/api/notifications/preferences", { headers: { Authorization: "Bearer valid-token" } }));
  const invalidPrefs = await handler(new Request("https://project.supabase.co/api/notifications/preferences", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ followsEnabled: "false" }),
  }));
  const updatedPrefs = await handler(new Request("https://project.supabase.co/api/notifications/preferences", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ followsEnabled: false, reviewLikesEnabled: true }),
  }));
  const all = await handler(new Request("https://project.supabase.co/api/notifications/read-all", { method: "POST", headers: { Authorization: "Bearer valid-token" } }));
  if (page.status !== 200 || (await page.json()).content[0].type !== "FOLLOW" || unread.status !== 200 || (await unread.json()).count !== 1
    || read.status !== 204 || foreignRead.status !== 404 || prefs.status !== 200 || invalidPrefs.status !== 400
    || updatedPrefs.status !== 200 || !(await updatedPrefs.json()).reviewLikesEnabled || all.status !== 204
    || JSON.stringify(calls) !== JSON.stringify([["page", 2, 50], ["read", 5], ["read", 9], ["preferences", false, true], ["all"]])) {
    throw new Error(`Notification contract or recipient guard changed: ${JSON.stringify(calls)}`);
  }
});

Deno.test("conversation routes validate identity/body and preserve unread/read and block results", async () => {
  const calls: unknown[] = [];
  const conversation = { id: 12, otherUser: { id: 7, username: "filmfan", displayName: null, avatarUrl: null }, updatedAt: "2026-11-09T12:00:00Z", lastMessage: null };
  const message = { id: 13, conversationId: 12, senderId: 42, body: "hello", createdAt: "2026-11-09T12:01:00Z", readAt: null };
  const handler = authHandler({
    async getConversations(_user, page, size) { calls.push(["list", page, size]); return { content: [conversation], totalPages: 1, totalElements: 1, number: page }; },
    async getUnreadMessageCount() { return 1; },
    async startConversation(_user, id) { calls.push(["start", id]); return id === 7 ? conversation : null; },
    async getConversationMessages(_user, id, page, size) { calls.push(["messages", id, page, size]); return { content: [message], totalPages: 1, totalElements: 1, number: page }; },
    async sendConversationMessage(_user, id, body) { calls.push(["send", id, body]); return id === 12 ? { ...message, body } : null; },
    async markConversationRead(_user, id) { calls.push(["read", id]); return id === 12; },
  });
  const list = await handler(new Request("https://project.supabase.co/api/conversations?page=0&size=100", { headers: { Authorization: "Bearer valid-token" } }));
  const count = await handler(new Request("https://project.supabase.co/api/conversations/unread-count", { headers: { Authorization: "Bearer valid-token" } }));
  const started = await handler(new Request("https://project.supabase.co/api/conversations", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ userId: 7, id: 999 }),
  }));
  const invalid = await handler(new Request("https://project.supabase.co/api/conversations/12/messages", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ body: "  " }),
  }));
  const page = await handler(new Request("https://project.supabase.co/api/conversations/12/messages?page=0&size=80", { headers: { Authorization: "Bearer valid-token" } }));
  const sent = await handler(new Request("https://project.supabase.co/api/conversations/12/messages", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ body: "  hello  ", senderId: 7 }),
  }));
  const read = await handler(new Request("https://project.supabase.co/api/conversations/12/read", { method: "POST", headers: { Authorization: "Bearer valid-token" } }));
  const missing = await handler(new Request("https://project.supabase.co/api/conversations/99/read", { method: "POST", headers: { Authorization: "Bearer valid-token" } }));
  if (list.status !== 200 || (await list.json()).content[0].id !== 12 || count.status !== 200 || (await count.json()).count !== 1
    || started.status !== 200 || invalid.status !== 400 || page.status !== 200 || (await page.json()).content[0].body !== "hello"
    || sent.status !== 200 || (await sent.json()).body !== "hello" || read.status !== 204 || missing.status !== 404
    || JSON.stringify(calls) !== JSON.stringify([["list", 0, 50], ["start", 7], ["messages", 12, 0, 50], ["send", 12, "hello"], ["read", 12], ["read", 99]])) {
    throw new Error(`Conversation API contract changed: ${JSON.stringify(calls)}`);
  }
});

Deno.test("journal routes preserve language fallback, archive filters, paging, and public access", async () => {
  const calls: unknown[] = [];
  const article = { id: 21, slug: "uk-only", language: "uk", category: "Essays", title: "Українська стаття",
    excerpt: null, creditLine: null, content: "Текст", coverUrl: null, audioUrl: null, publishedAt: "2025-03-12T10:00:00Z" };
  const handler = handlerWith({
    async getJournal(language, category, year, month, page, size) {
      calls.push(["list", language, category, year, month, page, size]);
      return { content: [article], totalPages: 1, totalElements: 1, number: page };
    },
    async getJournalArchive(language) { calls.push(["archive", language]); return [{ year: 2025, month: 3, articleCount: 1 }]; },
    async getJournalArticle(language, slug) { calls.push(["article", language, slug]); return slug === "uk-only" ? article : null; },
  });
  const page = await handler(new Request("https://project.supabase.co/api/journal/articles?language=en&category=%20Essays%20&year=2025&month=3&page=2&size=999"));
  const archive = await handler(new Request("https://project.supabase.co/api/journal/articles/archive?language=fr"));
  const detail = await handler(new Request("https://project.supabase.co/api/journal/articles/uk-only?language=en"));
  const missing = await handler(new Request("https://project.supabase.co/api/journal/articles/missing?language=en"));
  const badArchive = await handler(new Request("https://project.supabase.co/api/journal/articles?year=2025"));
  const method = await handler(new Request("https://project.supabase.co/api/journal/articles", { method: "POST" }));
  if (page.status !== 200 || (await page.json()).content[0].language !== "uk" || archive.status !== 200
    || (await archive.json())[0].articleCount !== 1 || detail.status !== 200 || missing.status !== 404
    || badArchive.status !== 400 || method.status !== 405
    || JSON.stringify(calls) !== JSON.stringify([["list", "en", "Essays", 2025, 3, 2, 50], ["archive", "uk"], ["article", "en", "uk-only"], ["article", "en", "missing"]])) {
    throw new Error(`Journal routes changed fallback or pagination contract: ${JSON.stringify(calls)}`);
  }
});

Deno.test("newsletter subscription requires confirmed identity and accepts only a boolean preference", async () => {
  const calls: unknown[] = [];
  const handler = authHandler({
    async getNewsletterSubscription() { calls.push(["get"]); return { subscribed: false }; },
    async updateNewsletterSubscription(_user, subscribed) { calls.push(["set", subscribed]); return { subscribed }; },
  });
  const denied = await handler(new Request("https://project.supabase.co/api/newsletter/subscription"));
  const read = await handler(new Request("https://project.supabase.co/api/newsletter/subscription", { headers: { Authorization: "Bearer valid-token" } }));
  const invalid = await handler(new Request("https://project.supabase.co/api/newsletter/subscription", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ subscribed: "yes" }),
  }));
  const update = await handler(new Request("https://project.supabase.co/api/newsletter/subscription", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ subscribed: true, userId: 1 }),
  }));
  if (denied.status !== 401 || read.status !== 200 || (await read.json()).subscribed !== false || invalid.status !== 400
    || update.status !== 200 || (await update.json()).subscribed !== true
    || JSON.stringify(calls) !== JSON.stringify([["get"], ["set", true]])) {
    throw new Error(`Newsletter ownership/input contract changed: ${JSON.stringify(calls)}`);
  }
});

Deno.test("admin journal routes validate fields, preserve admin-only methods, and ignore privilege fields", async () => {
  const calls: unknown[] = [];
  const saved = { id: 25, slug: "managed", language: "en", category: "Film", title: "Managed", excerpt: null,
    creditLine: null, content: "Body", coverUrl: null, audioUrl: null, publishedAt: null };
  const handler = authHandler({
    async getAdminJournalArticles(_user, page, size) {
      calls.push(["list", page, size]);
      return { content: [saved], totalPages: 1, totalElements: 1, number: page };
    },
    async createAdminJournalArticle(_user, body) { calls.push(["create", body]); return saved; },
    async updateAdminJournalArticle(_user, id, body) { calls.push(["update", id, body]); return id === 25 ? saved : null; },
  });
  const denied = await authHandler({})(new Request("https://project.supabase.co/api/admin/journal/articles"));
  const list = await handler(new Request("https://project.supabase.co/api/admin/journal/articles?page=1&size=200", { headers: { Authorization: "Bearer valid-token" } }));
  const invalid = await handler(new Request("https://project.supabase.co/api/admin/journal/articles", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ slug: "x", language: "fr", category: "Film", title: "Title", content: "Body", audioUrl: "javascript:alert(1)" }),
  }));
  const create = await handler(new Request("https://project.supabase.co/api/admin/journal/articles", {
    method: "POST", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ slug: " managed ", language: "en", category: " Film ", title: " Managed ", content: "Body", published: true, authorId: 999, role: "ADMIN" }),
  }));
  const missing = await handler(new Request("https://project.supabase.co/api/admin/journal/articles/999", {
    method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ slug: "managed", language: "en", category: "Film", title: "Managed", content: "Body" }),
  }));
  const createdBody = (calls.find((call) => Array.isArray(call) && call[0] === "create") as [string, Record<string, unknown>] | undefined)?.[1];
  if (denied.status !== 401 || list.status !== 200 || (await list.json()).number !== 1 || invalid.status !== 400
    || create.status !== 200 || (await create.json()).id !== 25 || createdBody?.slug !== "managed"
    || Object.hasOwn(createdBody ?? {}, "authorId") || Object.hasOwn(createdBody ?? {}, "role") || missing.status !== 404
    || JSON.stringify(calls.map((call) => Array.isArray(call) && call[0] === "create" ? [call[0], (call[1] as AdminJournalArticleRequest).published] : call))
      !== JSON.stringify([["list", 1, 100], ["create", true], ["update", 999, { slug: "managed", language: "en", category: "Film", title: "Managed", excerpt: null, content: "Body", coverUrl: null, audioUrl: null, published: false }]])) {
    throw new Error(`Admin journal route validation/response contract changed: ${JSON.stringify(calls)}`);
  }
});

Deno.test("admin newsletter routes queue published articles and return delivery status", async () => {
  const calls: unknown[] = [];
  const handler = authHandler({
    async queueAdminNewsletter(_user, articleId) { calls.push(["queue", articleId]); return { articleId, recipients: 2 }; },
    async getAdminNewsletterStatus(_user, articleId) {
      calls.push(["status", articleId]);
      return articleId === 7 ? { articleId, pending: 2, sending: 0, sent: 1, failed: 0, cancelled: 0 } : null;
    },
  });
  const headers = { Authorization: "Bearer valid-token" };
  const unauthenticated = await authHandler({})(new Request("https://project.supabase.co/api/admin/journal/articles/7/newsletter", { method: "POST" }));
  const queued = await handler(new Request("https://project.supabase.co/api/admin/journal/articles/7/newsletter", { method: "POST", headers }));
  const status = await handler(new Request("https://project.supabase.co/api/admin/journal/articles/7/newsletter", { headers }));
  const missing = await handler(new Request("https://project.supabase.co/api/admin/journal/articles/99/newsletter", { headers }));
  const invalidMethod = await handler(new Request("https://project.supabase.co/api/admin/journal/articles/7/newsletter", { method: "PUT", headers }));
  if (unauthenticated.status !== 401 || queued.status !== 200 || (await queued.json()).recipients !== 2
    || status.status !== 200 || (await status.json()).pending !== 2 || missing.status !== 404 || invalidMethod.status !== 405
    || JSON.stringify(calls) !== JSON.stringify([["queue", 7], ["status", 7], ["status", 99]])) {
    throw new Error(`Admin newsletter contract changed: ${JSON.stringify({ calls, statuses: [unauthenticated.status, queued.status, status.status, missing.status, invalidMethod.status] })}`);
  }
});

Deno.test("admin moderation routes preserve filters, status codes, audit payloads, and bulk validation", async () => {
  const calls: unknown[] = [];
  const review = { id: 21, movieId: 7, movieTitle: "Film", userId: 3, username: "member", content: "Review",
    rating: 4, isHidden: true, moderatedReason: "Rule", moderatedAt: "2026-11-09T12:00:00Z", createdAt: "2026-11-08T12:00:00Z",
    likesCount: 0, commentsCount: 0 };
  const comment = { id: 31, reviewId: 21, userId: 4, username: "commenter", content: "Comment", isHidden: false,
    moderatedReason: null, moderatedAt: null, createdAt: "2026-11-08T13:00:00Z", parentLikesCount: 0, parentRepliesCount: 0 };
  const queueItem = { type: "REVIEW" as const, id: 22, parentId: null, movieId: 7, subject: "Film", userId: 5,
    username: "queue-user", content: "Needs review", createdAt: "2026-11-07T10:00:00Z" };
  const handler = authHandler({
    async getAdminReviews(_user, filters, page, size) {
      calls.push(["reviews", filters, page, size]);
      return { content: [review], totalPages: 1, totalElements: 1, number: page };
    },
    async publishAdminReview(_user, id) { calls.push(["review-publish", id]); return { ...review, isHidden: false, publicationPending: false }; },
    async updateAdminReviewContent(_user, id, content) { calls.push(["review-edit", id, content]); return { ...review, id, content }; },
    async setAdminReviewHidden(_user, id, hidden, reason) { calls.push(["review-hidden", id, hidden, reason]); return { ...review, id, isHidden: hidden, moderatedReason: reason }; },
    async deleteAdminReview(_user, id) { calls.push(["review-delete", id]); return id === 21; },
    async getAdminComments(_user, hidden, pending, page, size) { calls.push(["comments", hidden, pending, page, size]); return { content: [comment], totalPages: 1, totalElements: 1, number: page }; },
    async publishAdminComment(_user, id) { calls.push(["comment-publish", id]); return { ...comment, publicationPending: false }; },
    async setAdminCommentHidden(_user, id, hidden, reason) { calls.push(["comment-hidden", id, hidden, reason]); return { ...comment, id, isHidden: hidden, moderatedReason: reason }; },
    async deleteAdminComment(_user, id) { calls.push(["comment-delete", id]); return id === 31; },
    async getAdminModerationQueue(_user, type, query, page, size) { calls.push(["queue", type, query, page, size]); return { content: [queueItem], totalPages: 1, totalElements: 1, number: page }; },
    async hideAdminModerationItem(_user, type, id, reason) { calls.push(["queue-hide", type, id, reason]); },
    async bulkHideAdminModeration(_user, items, reason) { calls.push(["bulk", items, reason]); return items.length; },
  });
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "application/json" };
  const denied = await authHandler({})(new Request("https://project.supabase.co/api/admin/reviews"));
  const reviewList = await handler(new Request("https://project.supabase.co/api/admin/reviews?movieId=7&userId=3&hidden=true&page=-2&size=100", { headers }));
  const pendingReviewList = await handler(new Request("https://project.supabase.co/api/admin/reviews?pending=true", { headers }));
  const publishReview = await handler(new Request("https://project.supabase.co/api/admin/reviews/21/publish", { method: "POST", headers }));
  const pendingCommentList = await handler(new Request("https://project.supabase.co/api/admin/comments?pending=true", { headers }));
  const publishComment = await handler(new Request("https://project.supabase.co/api/admin/comments/31/publish", { method: "POST", headers }));
  const invalidList = await handler(new Request("https://project.supabase.co/api/admin/reviews?hidden=perhaps", { headers }));
  const reviewHide = await handler(new Request("https://project.supabase.co/api/admin/reviews/21/hide", { method: "POST", headers, body: JSON.stringify({ reason: " Rule ", role: "ADMIN" }) }));
  const reviewUnhide = await handler(new Request("https://project.supabase.co/api/admin/reviews/21/unhide", { method: "POST", headers: { Authorization: "Bearer valid-token" } }));
  const reviewEdit = await handler(new Request("https://project.supabase.co/api/admin/reviews/21", { method: "PATCH", headers, body: JSON.stringify({ content: "Updated review" }) }));
  const invalidReviewEdit = await handler(new Request("https://project.supabase.co/api/admin/reviews/21", { method: "PATCH", headers, body: JSON.stringify({ content: " ", rating: 1 }) }));
  const unauthorizedReviewEdit = await authHandler({})(new Request("https://project.supabase.co/api/admin/reviews/21", { method: "PATCH", body: JSON.stringify({ content: "Updated review" }) }));
  const reviewDelete = await handler(new Request("https://project.supabase.co/api/admin/reviews/21", { method: "DELETE", headers }));
  const missingComment = await handler(new Request("https://project.supabase.co/api/admin/comments/99", { method: "DELETE", headers }));
  const queue = await handler(new Request("https://project.supabase.co/api/admin/moderation/queue?type=comment&query=%20name%20&page=1&size=75", { headers }));
  const invalidType = await handler(new Request("https://project.supabase.co/api/admin/moderation/queue?type=movie", { headers }));
  const queueHide = await handler(new Request("https://project.supabase.co/api/admin/moderation/COMMENT/31/hide", { method: "POST", headers, body: JSON.stringify({ reason: "Spam" }) }));
  const bulk = await handler(new Request("https://project.supabase.co/api/admin/moderation/bulk-hide", { method: "POST", headers, body: JSON.stringify({ items: [{ type: "REVIEW", id: 22 }, { type: "COMMENT", id: 32 }], reason: "Repeated abuse" }) }));
  const invalidBulk = await handler(new Request("https://project.supabase.co/api/admin/moderation/bulk-hide", { method: "POST", headers, body: JSON.stringify({ items: [], reason: " " }) }));
  const forbidden = authHandler({ async getAdminReviews() { throw new RewindApiError(403, "Administrator access required"); } });
  const forbiddenList = await forbidden(new Request("https://project.supabase.co/api/admin/reviews", { headers }));
  const reviewListBody = await reviewList.json();
  const queueBody = await queue.json();
  if (denied.status !== 401 || reviewList.status !== 200 || reviewListBody.content[0].movieTitle !== "Film"
    || pendingReviewList.status !== 200 || publishReview.status !== 200 || (await publishReview.json()).publicationPending !== false
    || pendingCommentList.status !== 200 || publishComment.status !== 200 || (await publishComment.json()).publicationPending !== false
    || invalidList.status !== 400 || reviewHide.status !== 200 || (await reviewHide.json()).moderatedReason !== " Rule "
    || reviewUnhide.status !== 200 || (await reviewUnhide.json()).moderatedReason !== null
    || reviewEdit.status !== 200 || (await reviewEdit.json()).content !== "Updated review"
    || invalidReviewEdit.status !== 400 || unauthorizedReviewEdit.status !== 401
    || reviewDelete.status !== 204 || missingComment.status !== 404
    || queue.status !== 200 || queueBody.content[0].type !== "REVIEW" || invalidType.status !== 400
    || queueHide.status !== 200 || (await queueHide.text()) !== "" || bulk.status !== 200 || (await bulk.json()).hidden !== 2
    || invalidBulk.status !== 400 || forbiddenList.status !== 403
    || JSON.stringify(calls) !== JSON.stringify([
      ["reviews", { movieId: 7, userId: 3, hidden: true, pending: null }, 0, 50],
      ["reviews", { movieId: null, userId: null, hidden: null, pending: true }, 0, 20], ["review-publish", 21],
      ["comments", null, true, 0, 20], ["comment-publish", 31], ["review-hidden", 21, true, " Rule "],
      ["review-hidden", 21, false, null], ["review-edit", 21, "Updated review"], ["review-delete", 21], ["comment-delete", 99],
      ["queue", "COMMENT", " name ", 1, 50], ["queue-hide", "COMMENT", 31, "Spam"],
      ["bulk", [{ type: "REVIEW", id: 22 }, { type: "COMMENT", id: 32 }], "Repeated abuse"],
    ])) {
    throw new Error(`Admin moderation contract changed: ${JSON.stringify({ calls, statuses: [denied.status, reviewList.status, invalidList.status, reviewHide.status, reviewUnhide.status, reviewDelete.status, missingComment.status, queue.status, invalidType.status, queueHide.status, bulk.status, invalidBulk.status, forbiddenList.status] })}`);
  }
});

Deno.test("admin user routes preserve paging, fields, validation, active/HQ actions, and overview contracts", async () => {
  const calls: unknown[] = [];
  const user = { id: 8, username: "cinephile", displayName: "Film Fan", email: "person@example.test", role: "USER",
    avatarUrl: null, isActive: true, isHq: false, createdAt: "2026-11-01T10:00:00Z" };
  const handler = authHandler({
    async getAdminUsers(_auth, query, page, size) { calls.push(["list", query, page, size]); return { content: [user], totalPages: 1, totalElements: 1, number: page }; },
    async getAdminUser(_auth, id) { calls.push(["get", id]); return id === 8 ? user : null; },
    async getAdminUserOverview(_auth, id) {
      calls.push(["overview", id]);
      return id === 8 ? { stats: { watched: 3, reviews: 2, ratings: 4, watchlist: 5, favorites: 6, comments: 7, likesReceived: 8, followers: 9, customLists: 1 }, lastActivityAt: null, adminHistory: [] } : null;
    },
    async updateAdminUser(_auth, id, update) { calls.push(["update", id, update]); return id === 8 ? { ...user, ...update } : null; },
    async setAdminUserActive(_auth, id, active) { calls.push(["active", id, active]); return id === 8; },
    async setAdminUserHq(_auth, id, hq) { calls.push(["hq", id, hq]); return id === 8 ? { ...user, isHq: hq } : null; },
  });
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "application/json" };
  const unauthenticated = await authHandler({})(new Request("https://project.supabase.co/api/admin/users"));
  const list = await handler(new Request("https://project.supabase.co/api/admin/users?q=%20FILM%20&page=-2&size=80", { headers }));
  const get = await handler(new Request("https://project.supabase.co/api/admin/users/8", { headers }));
  const missing = await handler(new Request("https://project.supabase.co/api/admin/users/99/overview", { headers }));
  const overview = await handler(new Request("https://project.supabase.co/api/admin/users/8/overview", { headers }));
  const updated = await handler(new Request("https://project.supabase.co/api/admin/users/8", { method: "PATCH", headers,
    body: JSON.stringify({ username: "  cinephile2  ", displayName: "Updated", avatarUrl: "https://example.test/avatar.png", role: " admin ", isActive: false, email: "attacker@example.test", id: 99 }) }));
  const invalidUpdate = await handler(new Request("https://project.supabase.co/api/admin/users/8", { method: "PATCH", headers, body: JSON.stringify({ role: "OWNER" }) }));
  const invalidName = await handler(new Request("https://project.supabase.co/api/admin/users/8", { method: "PATCH", headers, body: JSON.stringify({ username: " " }) }));
  const deactivated = await handler(new Request("https://project.supabase.co/api/admin/users/8/deactivate", { method: "POST", headers }));
  const activated = await handler(new Request("https://project.supabase.co/api/admin/users/8/activate", { method: "POST", headers }));
  const invalidHq = await handler(new Request("https://project.supabase.co/api/admin/users/8/hq", { method: "PUT", headers, body: JSON.stringify({ hq: "true" }) }));
  const hq = await handler(new Request("https://project.supabase.co/api/admin/users/8/hq", { method: "PUT", headers, body: JSON.stringify({ hq: true }) }));
  const forbidden = await authHandler({ async getAdminUsers() { throw new RewindApiError(403, "Administrator access required"); } })(
    new Request("https://project.supabase.co/api/admin/users", { headers }),
  );
  const overviewBody = await overview.json();
  if (unauthenticated.status !== 401 || list.status !== 200 || (await list.json()).number !== 0
    || get.status !== 200 || (await get.json()).email !== user.email || missing.status !== 404
    || overview.status !== 200 || overviewBody.stats.likesReceived !== 8 || overviewBody.stats.followers !== 9
    || updated.status !== 200 || (await updated.json()).role !== "ADMIN" || invalidUpdate.status !== 400 || invalidName.status !== 400
    || deactivated.status !== 200 || activated.status !== 200 || invalidHq.status !== 400 || hq.status !== 200
    || forbidden.status !== 403
    || JSON.stringify(calls) !== JSON.stringify([
      ["list", "FILM", 0, 50], ["get", 8], ["overview", 99], ["overview", 8],
      ["update", 8, { username: "  cinephile2  ", displayName: "Updated", avatarUrl: "https://example.test/avatar.png", role: "ADMIN", isActive: false }],
      ["active", 8, false], ["active", 8, true], ["hq", 8, true],
    ])) {
    throw new Error(`Admin user contract changed: ${JSON.stringify({ calls, statuses: [unauthenticated.status, list.status, get.status, missing.status, overview.status, updated.status, invalidUpdate.status, invalidName.status, deactivated.status, activated.status, invalidHq.status, hq.status, forbidden.status] })}`);
  }
});

Deno.test("admin list routes preserve paging, visibility updates, deletion guards, and authorization", async () => {
  const calls: unknown[] = [];
  const list = { id: 19, userId: 4, username: "member", name: "Favorites", description: "Films",
    listType: "CUSTOM" as const, isPublic: true, itemCount: 3, createdAt: "2026-11-01T10:00:00Z", updatedAt: "2026-11-09T10:00:00Z", featuredPosition: null as number | null, featuredCategory: null as AdminListResponse["featuredCategory"] };
  const handler = authHandler({
    async getAdminLists(_auth, page, size, pending) { calls.push(["list", page, size, pending]); return { content: [list], totalPages: 1, totalElements: 1, number: page }; },
    async publishAdminList(_auth, id) { calls.push(["publish", id]); return id === 19 ? { ...list, isPublic: true, publicationPending: false } : null; },
    async setAdminListVisibility(_auth, id, visible) { calls.push(["visibility", id, visible]); return id === 19 ? { ...list, isPublic: visible } : null; },
    async setAdminListFeatured(_auth, id, featured) { calls.push(["featured", id, featured]); return id === 19 ? { ...list, featuredPosition: featured ? 0 : null } : id === 21 ? "NOT_ELIGIBLE" : null; },
    async moveAdminListFeatured(_auth, id, direction) { calls.push(["move-featured", id, direction]); return id === 19 ? "OK" : id === 20 ? "BOUNDARY" : id === 21 ? "NOT_ELIGIBLE" : "NOT_FOUND"; },
    async deleteAdminList(_auth, id) { calls.push(["delete", id]); return id === 19 ? "OK" : id === 20 ? "SYSTEM_LIST" : "NOT_FOUND"; },
  });
  const headers = { Authorization: "Bearer valid-token" };
  const unauthenticated = await authHandler({})(new Request("https://project.supabase.co/api/admin/lists"));
  const page = await handler(new Request("https://project.supabase.co/api/admin/lists?page=-1&size=500", { headers }));
  const pendingPage = await handler(new Request("https://project.supabase.co/api/admin/lists?pending=true", { headers }));
  const publish = await handler(new Request("https://project.supabase.co/api/admin/lists/19/publish", { method: "POST", headers }));
  const invalidPage = await handler(new Request("https://project.supabase.co/api/admin/lists?page=bad", { headers }));
  const hide = await handler(new Request("https://project.supabase.co/api/admin/lists/19/visibility?visible=false", { method: "PUT", headers }));
  const invalidVisibility = await handler(new Request("https://project.supabase.co/api/admin/lists/19/visibility?visible=yes", { method: "PUT", headers }));
  const missing = await handler(new Request("https://project.supabase.co/api/admin/lists/99/visibility?visible=true", { method: "PUT", headers }));
  const systemVisibility = await handler(new Request("https://project.supabase.co/api/admin/lists/20/visibility?visible=true", { method: "PUT", headers }));
  const featured = await handler(new Request("https://project.supabase.co/api/admin/lists/19/featured?featured=true", { method: "PUT", headers }));
  const unfeatured = await handler(new Request("https://project.supabase.co/api/admin/lists/19/featured?featured=false", { method: "PUT", headers }));
  const invalidFeatured = await handler(new Request("https://project.supabase.co/api/admin/lists/19/featured?featured=yes", { method: "PUT", headers }));
  const ineligibleFeatured = await handler(new Request("https://project.supabase.co/api/admin/lists/21/featured?featured=true", { method: "PUT", headers }));
  const reordered = await handler(new Request("https://project.supabase.co/api/admin/lists/19/featured-position?direction=up", { method: "PUT", headers }));
  const invalidDirection = await handler(new Request("https://project.supabase.co/api/admin/lists/19/featured-position?direction=sideways", { method: "PUT", headers }));
  const boundary = await handler(new Request("https://project.supabase.co/api/admin/lists/20/featured-position?direction=down", { method: "PUT", headers }));
  const ineligibleReorder = await handler(new Request("https://project.supabase.co/api/admin/lists/21/featured-position?direction=up", { method: "PUT", headers }));
  const missingReorder = await handler(new Request("https://project.supabase.co/api/admin/lists/99/featured-position?direction=up", { method: "PUT", headers }));
  const deleted = await handler(new Request("https://project.supabase.co/api/admin/lists/19", { method: "DELETE", headers }));
  const systemDelete = await handler(new Request("https://project.supabase.co/api/admin/lists/20", { method: "DELETE", headers }));
  if (unauthenticated.status !== 401 || page.status !== 200 || (await page.json()).content[0].itemCount !== 3
    || pendingPage.status !== 200 || publish.status !== 200 || (await publish.json()).publicationPending !== false
    || invalidPage.status !== 400 || hide.status !== 200 || (await hide.json()).isPublic !== false
    || invalidVisibility.status !== 400 || missing.status !== 404 || systemVisibility.status !== 404 || deleted.status !== 204
    || featured.status !== 200 || (await featured.json()).featuredPosition !== 0
    || unfeatured.status !== 200 || (await unfeatured.json()).featuredPosition !== null || invalidFeatured.status !== 400 || ineligibleFeatured.status !== 409
    || reordered.status !== 204 || invalidDirection.status !== 400 || boundary.status !== 409 || ineligibleReorder.status !== 409 || missingReorder.status !== 404
    || systemDelete.status !== 400 || JSON.stringify(calls) !== JSON.stringify([
      ["list", 0, 100, null], ["list", 0, 50, true], ["publish", 19], ["visibility", 19, false], ["visibility", 99, true], ["visibility", 20, true],
      ["featured", 19, true], ["featured", 19, false], ["featured", 21, true],
      ["move-featured", 19, "up"], ["move-featured", 20, "down"],
      ["move-featured", 21, "up"], ["move-featured", 99, "up"], ["delete", 19], ["delete", 20],
    ])) {
    throw new Error(`Admin list contract changed: ${JSON.stringify({ calls, statuses: [unauthenticated.status, page.status, invalidPage.status, hide.status, invalidVisibility.status, missing.status, systemVisibility.status, featured.status, unfeatured.status, invalidFeatured.status, ineligibleFeatured.status, reordered.status, invalidDirection.status, boundary.status, ineligibleReorder.status, missingReorder.status, deleted.status, systemDelete.status] })}`);
  }
});

Deno.test("admin dashboard, audit, and site settings preserve authorization and validation", async () => {
  const calls: unknown[] = [];
  const setting = { key: "default_locale", value: "en", updatedBy: 8, updatedAt: "2026-11-09T12:00:00Z" };
  const handler = authHandler({
    async getAdminDashboard() { calls.push(["dashboard"]); return { users: 9, activeUsers: 8, hqUsers: 2, movies: 50, reviews: 4, hiddenReviews: 1 }; },
    async getAdminActivityOverview() {
      calls.push(["activity"]);
      return { users: [{ id: 9, username: "latest", displayName: "Latest User", email: "latest@example.invalid", followerCount: 3, isActive: true }],
        metrics: { averageWatched: 2.5, averageReviews: 1.2, averageAllLists: 4, averageCustomLists: 1, averageSessionMinutes: null, averageWatchlist: 0.8 } };
    },
    async getAdminAuditLogs(_auth, page, size) { calls.push(["audit", page, size]); return { content: [{ id: 2, adminId: 8, action: "SITE_SETTING_UPDATED", targetType: "SITE_SETTING", targetId: null, metadata: "default_locale", createdAt: setting.updatedAt }], totalPages: 1, totalElements: 1, number: page }; },
    async getAdminSettings() { calls.push(["settings"]); return [setting]; },
    async updateAdminSetting(_auth, key, value) { calls.push(["update", key, value]); return key === setting.key || key === "theme_colors" ? { ...setting, key, value } : null; },
  });
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "application/json" };
  const dashboard = await handler(new Request("https://project.supabase.co/api/admin/dashboard", { headers }));
  const activity = await handler(new Request("https://project.supabase.co/api/admin/activity", { headers }));
  const activityBody = await activity.json();
  const wrongActivityMethod = await handler(new Request("https://project.supabase.co/api/admin/activity", { method: "POST", headers }));
  const audit = await handler(new Request("https://project.supabase.co/api/admin/audit-logs?page=0&size=500", { headers }));
  const settings = await handler(new Request("https://project.supabase.co/api/admin/settings", { headers }));
  const update = await handler(new Request("https://project.supabase.co/api/admin/settings/default_locale", { method: "PUT", headers, body: JSON.stringify({ value: " UK " }) }));
  const invalidValue = await handler(new Request("https://project.supabase.co/api/admin/settings/maintenance_mode", { method: "PUT", headers, body: JSON.stringify({ value: "sometimes" }) }));
  const validThemeColors = JSON.stringify({ teal: "#5A8A90", stone: "#938D7D", amber: "#D69251", background: "#000000", surface: "#FFFFFF" });
  const themeColors = await handler(new Request("https://project.supabase.co/api/admin/settings/theme_colors", { method: "PUT", headers, body: JSON.stringify({ value: validThemeColors }) }));
  const invalidThemeColors = await handler(new Request("https://project.supabase.co/api/admin/settings/theme_colors", { method: "PUT", headers, body: JSON.stringify({ value: JSON.stringify({ teal: "red" }) }) }));
  const invalidSiteName = await handler(new Request("https://project.supabase.co/api/admin/settings/site_name", { method: "PUT", headers, body: JSON.stringify({ value: "x".repeat(81) }) }));
  const invalidKey = await handler(new Request("https://project.supabase.co/api/admin/settings/role", { method: "PUT", headers, body: JSON.stringify({ value: "ADMIN" }) }));
  const unauthenticated = await authHandler({})(new Request("https://project.supabase.co/api/admin/dashboard"));
  if (dashboard.status !== 200 || (await dashboard.json()).hiddenReviews !== 1 || activity.status !== 200
    || activityBody.users[0].email !== "latest@example.invalid" || activityBody.metrics.averageSessionMinutes !== null
    || wrongActivityMethod.status !== 405 || audit.status !== 200 || (await audit.json()).content[0].metadata !== "default_locale"
    || settings.status !== 200 || (await settings.json())[0].value !== "en" || update.status !== 200 || (await update.json()).value !== "UK"
    || invalidValue.status !== 400 || themeColors.status !== 200 || (await themeColors.json()).value !== validThemeColors
    || invalidThemeColors.status !== 400 || invalidSiteName.status !== 400 || invalidKey.status !== 400 || unauthenticated.status !== 401
    || JSON.stringify(calls) !== JSON.stringify([["dashboard"], ["activity"], ["audit", 0, 100], ["settings"], ["update", "default_locale", "UK"], ["update", "theme_colors", validThemeColors]])) {
    throw new Error(`Admin dashboard/settings contract changed: ${JSON.stringify({ calls, statuses: [dashboard.status, activity.status, wrongActivityMethod.status, audit.status, settings.status, update.status, invalidValue.status, invalidSiteName.status, invalidKey.status, unauthenticated.status] })}`);
  }
});

Deno.test("admin site policy setting writes validate every new key before persistence", async () => {
  const updates: Array<[string, string]> = [];
  const handler = authHandler({
    async updateAdminSetting(_auth, key, value) { updates.push([key, value]); return { key, value, updatedBy: 8, updatedAt: "2026-12-01T00:00:00Z" }; },
  });
  const valid = [
    ["site_timezone", "Europe/Kyiv"], ["site_font", "inter"], ["publication_policy", "manual"],
    ["monthly_review_limit", "999"], ["monthly_list_limit", "1"], ["content_character_limit", "500"],
    ["catalog_refresh_frequency", "weekly"],
  ] as const;
  for (const [key, value] of valid) {
    const response = await handler(new Request(`https://project.supabase.co/api/admin/settings/${key}`, {
      method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ value }),
    }));
    if (response.status !== 200 || (await response.json()).value !== value) throw new Error(`${key} was not saved as a validated setting`);
  }
  const invalid = [
    ["site_timezone", "Mars/Olympus"], ["site_font", "remote-font"], ["publication_policy", "automatic-ish"],
    ["monthly_review_limit", "1000"], ["monthly_list_limit", "0"], ["content_character_limit", "1.5"],
    ["catalog_refresh_frequency", "hourly"],
  ] as const;
  for (const [key, value] of invalid) {
    const response = await handler(new Request(`https://project.supabase.co/api/admin/settings/${key}`, {
      method: "PUT", headers: { Authorization: "Bearer valid-token", "Content-Type": "application/json" }, body: JSON.stringify({ value }),
    }));
    if (response.status !== 400) throw new Error(`${key} accepted invalid value ${value}`);
  }
  const unauthenticated = await handler(new Request("https://project.supabase.co/api/admin/settings/site_font", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: "inter" }),
  }));
  if (unauthenticated.status !== 401 || JSON.stringify(updates) !== JSON.stringify(valid)) {
    throw new Error(`Setting validation/auth contract failed: ${JSON.stringify({ unauthenticated: unauthenticated.status, updates })}`);
  }
});

Deno.test("admin site logo upload is confirmed-auth only, bounded image-only, and resettable", async () => {
  const calls: unknown[] = [];
  const handler = authHandler({
    async setAdminSiteLogo(_auth, image) {
      calls.push([image?.contentType ?? null, image?.extension ?? null]);
      return { key: "site_logo_url", value: image ? "site/logo" : "", updatedBy: 8, updatedAt: "2026-12-01T00:00:00Z" };
    },
  });
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "image/png" };
  const uploaded = await handler(new Request("https://project.supabase.co/api/admin/site-logo", {
    method: "POST", headers, body: Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB6kAAAAASUVORK5CYII="), c => c.charCodeAt(0)),
  }));
  const reset = await handler(new Request("https://project.supabase.co/api/admin/site-logo", {
    method: "DELETE", headers: { Authorization: "Bearer valid-token" },
  }));
  const wrongMethod = await handler(new Request("https://project.supabase.co/api/admin/site-logo", { headers: { Authorization: "Bearer valid-token" } }));
  const unsupported = await handler(new Request("https://project.supabase.co/api/admin/site-logo", {
    method: "POST", headers: { ...headers, "Content-Type": "image/svg+xml" }, body: "<svg/>",
  }));
  const unauthenticated = await handler(new Request("https://project.supabase.co/api/admin/site-logo", { method: "POST", headers: { "Content-Type": "image/png" }, body: new Uint8Array([1]) }));
  const forbidden = await authHandler({ async setAdminSiteLogo() { throw new RewindApiError(403, "Administrator access required"); } })(
    new Request("https://project.supabase.co/api/admin/site-logo", { method: "DELETE", headers: { Authorization: "Bearer valid-token" } }),
  );
  if (uploaded.status !== 200 || (await uploaded.json()).value !== "site/logo"
    || reset.status !== 200 || (await reset.json()).value !== ""
    || wrongMethod.status !== 405 || unsupported.status !== 415 || unauthenticated.status !== 401 || forbidden.status !== 403
    || JSON.stringify(calls) !== JSON.stringify([["image/png", "png"], [null, null]])) {
    throw new Error(`Admin logo authorization/input contract failed: ${JSON.stringify({ statuses: [uploaded.status, reset.status, wrongMethod.status, unsupported.status, unauthenticated.status, forbidden.status], calls })}`);
  }
});

Deno.test("public site config exposes safe settings and a validated palette without authentication", async () => {
  const handler = handlerWith({
    getPublicSiteConfig: async () => ({ defaultLocale: "en", journalEnabled: false, maintenanceMode: true, siteName: "Festival Rewind",
      siteTimezone: "Europe/London", siteFont: "inter",
      siteLogoUrl: "https://project.supabase.co/storage/v1/object/public/rewind-profile-media/site/logo?v=1796083200000",
      themeColors: { teal: "#5A8A90", stone: "#938D7D", amber: "#D69251", background: "#000000", surface: "#FFFFFF" }, secretSetting: "must stay private" }),
  } as Partial<RewindApiRepository>);
  const response = await handler(new Request("https://project.supabase.co/api/site/config", {
    headers: { Origin: pagesOrigin },
  }));
  const body = await response.json();
  if (body.siteTimezone !== "Europe/London" || body.siteFont !== "inter"
    || body.siteLogoUrl !== "https://project.supabase.co/storage/v1/object/public/rewind-profile-media/site/logo?v=1796083200000"
    || "secretSetting" in body) {
    throw new Error(`Validated public display settings were not included safely: ${JSON.stringify(body)}`);
  }
  const wrongMethod = await handler(new Request("https://project.supabase.co/api/site/config", { method: "POST" }));
  if (response.status !== 200 || JSON.stringify(body) !== JSON.stringify({ defaultLocale: "en", journalEnabled: false, maintenanceMode: true, siteName: "Festival Rewind",
    siteTimezone: "Europe/London", siteFont: "inter",
    siteLogoUrl: "https://project.supabase.co/storage/v1/object/public/rewind-profile-media/site/logo?v=1796083200000",
    themeColors: { teal: "#5A8A90", stone: "#938D7D", amber: "#D69251", background: "#000000", surface: "#FFFFFF" } })
    || response.headers.get("Cache-Control") !== "no-store"
    || response.headers.get("Access-Control-Allow-Origin") !== pagesOrigin
    || wrongMethod.status !== 405) {
    throw new Error(`Public site config contract failed: ${JSON.stringify({ status: response.status, body, cache: response.headers.get("Cache-Control"), wrongMethod: wrongMethod.status })}`);
  }
});

Deno.test("public site config falls back to the full palette when stored colors are invalid", async () => {
  const handler = handlerWith({
    getPublicSiteConfig: async () => ({ defaultLocale: "uk", journalEnabled: true, maintenanceMode: false, siteName: "REWIND",
      siteTimezone: "Invalid/Zone", siteFont: "unknown",
      siteLogoUrl: "https://evil.example/logo.png",
      themeColors: { teal: "#FF0000" } as never }),
  } as Partial<RewindApiRepository>);
  const response = await handler(new Request("https://project.supabase.co/api/site/config"));
  const body = await response.json();
  const fallback = { teal: "#5A8A90", stone: "#938D7D", amber: "#D69251", background: "#000000", surface: "#FFFFFF" };
  if (response.status !== 200 || JSON.stringify(body.themeColors) !== JSON.stringify(fallback)
    || body.siteTimezone !== "Europe/Kyiv" || body.siteFont !== "sf-pro-display" || body.siteLogoUrl !== null) {
    throw new Error(`Invalid stored display configuration was not replaced with the full fallback: ${JSON.stringify(body)}`);
  }
});

Deno.test("admin movie catalog routes preserve paging, validation, edits, deletes, and authorization", async () => {
  const calls: unknown[] = [];
  const movie = { id: 10, tmdbId: null, title: "Test Film", releaseDate: "2024-02-29", rating: 8.2, photoUrl: null,
    durationMinutes: 123, ageRating: "PG-13", reviewCount: 7, published: true };
  const handler = authHandler({
    async getAdminTmdbQuality() { calls.push(["quality"]); return { totalMovies: 50, tmdbLinkedMovies: 40, completeTmdbMovies: 20, missingPoster: 3, missingBackdrop: 4, missingPlot: 5, missingRuntime: 6, missingTrailer: 7, missingTmdbRating: 8, missingOriginalLanguage: 9, linkedCoveragePercent: 80, metadataCompletenessPercent: 50 }; },
    async getAdminMovies(_user, query, page, size) { calls.push(["list", query, page, size]); return { content: [movie], totalPages: 1, totalElements: 1, number: page }; },
    async createAdminMovie(_user, body) { calls.push(["create", body]); return { ...movie, title: body.title!, published: body.published ?? true }; },
    async updateAdminMovie(_user, id, body) { calls.push(["update", id, body]); return id === 10 ? { ...movie, ...body } : null; },
    async deleteAdminMovie(_user, id) { calls.push(["delete", id]); return id === 10; },
  });
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "application/json" };
  const quality = await handler(new Request("https://project.supabase.co/api/admin/movies/tmdb-quality", { headers }));
  const list = await handler(new Request("https://project.supabase.co/api/admin/movies?q=%20film%20&page=-1&size=300", { headers }));
  const invalidQuery = await handler(new Request(`https://project.supabase.co/api/admin/movies?q=${"x".repeat(121)}`, { headers }));
  const invalidMovie = await handler(new Request("https://project.supabase.co/api/admin/movies", { method: "POST", headers, body: JSON.stringify({ title: "  " }) }));
  const invalidNullPublishedCreate = await handler(new Request("https://project.supabase.co/api/admin/movies", { method: "POST", headers,
    body: JSON.stringify({ title: "Null publication state", published: null }) }));
  const created = await handler(new Request("https://project.supabase.co/api/admin/movies", { method: "POST", headers,
    body: JSON.stringify({ title: "New Film", originalLanguage: "FR", published: false, genreIds: [], actorCredits: [], rating: 9,
      trailerUrl: "https://example.test/trailer", tmdbId: 999, role: "ADMIN" }) }));
  const invalidDate = await handler(new Request("https://project.supabase.co/api/admin/movies/10", { method: "PUT", headers, body: JSON.stringify({ releaseDate: "2024-02-30" }) }));
  const invalidTrailer = await handler(new Request("https://project.supabase.co/api/admin/movies/10", { method: "PUT", headers, body: JSON.stringify({ trailerUrl: "javascript:alert(1)" }) }));
  const invalidPublished = await handler(new Request("https://project.supabase.co/api/admin/movies/10", { method: "PUT", headers, body: JSON.stringify({ published: "false" }) }));
  const invalidNullPublishedUpdate = await handler(new Request("https://project.supabase.co/api/admin/movies/10", { method: "PUT", headers,
    body: JSON.stringify({ published: null }) }));
  const invalidGenres = await handler(new Request("https://project.supabase.co/api/admin/movies/10", { method: "PUT", headers, body: JSON.stringify({ genreIds: [2, 2] }) }));
  const unpublished = await handler(new Request("https://project.supabase.co/api/admin/movies/10", { method: "PUT", headers, body: JSON.stringify({ published: false }) }));
  const updated = await handler(new Request("https://project.supabase.co/api/admin/movies/10", { method: "PUT", headers, body: JSON.stringify({ title: "Updated Film", tmdbId: 123, role: "ADMIN" }) }));
  const updatedMetadata = await handler(new Request("https://project.supabase.co/api/admin/movies/10", { method: "PUT", headers,
    body: JSON.stringify({ originalLanguage: "EN", genreIds: [2, 4], actorCredits: [{ actorId: 7, characterName: "Lead", castOrder: 0 }], directorIds: [3], producerIds: [] }) }));
  const missing = await handler(new Request("https://project.supabase.co/api/admin/movies/99", { method: "DELETE", headers }));
  const deleted = await handler(new Request("https://project.supabase.co/api/admin/movies/10", { method: "DELETE", headers }));
  const unauthenticated = await authHandler({})(new Request("https://project.supabase.co/api/admin/movies"));
  const listBody = await list.json();
  const createdBody = await created.json();
  if (quality.status !== 200 || (await quality.json()).metadataCompletenessPercent !== 50
    || list.status !== 200 || listBody.content[0].id !== 10 || listBody.content[0].durationMinutes !== 123 || listBody.content[0].published !== true
    || listBody.content[0].ageRating !== "PG-13" || listBody.content[0].reviewCount !== 7 || invalidQuery.status !== 400 || invalidMovie.status !== 400
    || created.status !== 200 || createdBody.tmdbId !== null || createdBody.published !== false
    || invalidDate.status !== 400 || invalidTrailer.status !== 400
    || invalidPublished.status !== 400 || invalidNullPublishedCreate.status !== 400 || invalidNullPublishedUpdate.status !== 400
    || invalidGenres.status !== 400 || unpublished.status !== 200 || (await unpublished.json()).published !== false
    || updated.status !== 200 || (await updated.json()).title !== "Updated Film"
    || updatedMetadata.status !== 200 || (await updatedMetadata.json()).originalLanguage !== "en"
    || missing.status !== 404 || deleted.status !== 204 || unauthenticated.status !== 401
    || JSON.stringify(calls) !== JSON.stringify([
      ["quality"], ["list", "film", 0, 100], ["create", { title: "New Film", trailerUrl: "https://example.test/trailer",
        originalLanguage: "fr", published: false, rating: 9, genreIds: [], actorCredits: [] }],
      ["update", 10, { published: false }], ["update", 10, { title: "Updated Film" }],
      ["update", 10, { originalLanguage: "en", genreIds: [2, 4], directorIds: [3], producerIds: [], actorCredits: [{ actorId: 7, characterName: "Lead", castOrder: 0 }] }],
      ["delete", 99], ["delete", 10],
    ])) {
    throw new Error(`Admin movie contract changed: ${JSON.stringify({ calls, statuses: [quality.status, list.status, invalidQuery.status, invalidMovie.status, created.status, invalidDate.status, invalidTrailer.status, updated.status, missing.status, deleted.status, unauthenticated.status] })}`);
  }
});

Deno.test("admin communications routes preserve notification filters, read state, deletes, and conversation paging", async () => {
  const calls: unknown[] = [];
  const notification = { id: 42, recipientId: 17, actorId: 8, type: "FOLLOW" as const, reviewId: null,
    createdAt: "2026-11-09T12:00:00Z", readAt: null };
  const handler = authHandler({
    async getAdminNotifications(_user, filters, page, size) {
      calls.push(["notifications", filters, page, size]);
      return { content: [notification], totalPages: 1, totalElements: 1, number: page };
    },
    async createAdminNotification(_user, body) { calls.push(["notification-create", body]); return notification; },
    async setAdminNotificationRead(_user, id, read) { calls.push(["notification-read", id, read]); return id === 42 ? { ...notification, readAt: read ? "2026-11-09T12:01:00Z" : null } : null; },
    async markAdminNotificationsRead(_user, type, recipientId) { calls.push(["notification-read-all", type, recipientId]); return 3; },
    async deleteAdminNotification(_user, id) { calls.push(["notification-delete", id]); return id === 42; },
    async deleteAdminNotifications(_user, filters) { calls.push(["notification-delete-all", filters]); return 2; },
    async getAdminConversations(_user, page, size) { calls.push(["conversations", page, size]); return { content: [], totalPages: 0, totalElements: 0, number: page }; },
    async deleteAdminConversation(_user, id) { calls.push(["conversation-delete", id]); return id === 7; },
  });
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "application/json" };
  const unauthenticated = await authHandler({})(new Request("https://project.supabase.co/api/admin/notifications"));
  const list = await handler(new Request("https://project.supabase.co/api/admin/notifications?type=FOLLOW&read=false&recipientId=17&page=0&size=500", { headers }));
  const invalidFilter = await handler(new Request("https://project.supabase.co/api/admin/notifications?type=follow", { headers }));
  const invalidCreate = await handler(new Request("https://project.supabase.co/api/admin/notifications", { method: "POST", headers, body: JSON.stringify({ recipientId: 8, actorId: 8, type: "FOLLOW", relatedUserId: 8 }) }));
  const created = await handler(new Request("https://project.supabase.co/api/admin/notifications", { method: "POST", headers, body: JSON.stringify({ recipientId: 17, actorId: 8, type: "FOLLOW", relatedUserId: 8, role: "ADMIN" }) }));
  const markedRead = await handler(new Request("https://project.supabase.co/api/admin/notifications/42/read", { method: "PATCH", headers }));
  const missing = await handler(new Request("https://project.supabase.co/api/admin/notifications/99/unread", { method: "PATCH", headers }));
  const readAll = await handler(new Request("https://project.supabase.co/api/admin/notifications/read-all?type=REVIEW_LIKED&recipientId=17", { method: "PATCH", headers }));
  const deleted = await handler(new Request("https://project.supabase.co/api/admin/notifications?type=FOLLOW&read=true&recipientId=17", { method: "DELETE", headers }));
  const deleteOne = await handler(new Request("https://project.supabase.co/api/admin/notifications/42", { method: "DELETE", headers }));
  const conversationList = await handler(new Request("https://project.supabase.co/api/admin/conversations?page=-1&size=500", { headers }));
  const conversationDelete = await handler(new Request("https://project.supabase.co/api/admin/conversations/7", { method: "DELETE", headers }));
  const missingConversation = await handler(new Request("https://project.supabase.co/api/admin/conversations/99", { method: "DELETE", headers }));
  if (unauthenticated.status !== 401 || list.status !== 200 || (await list.json()).content[0].id !== 42
    || invalidFilter.status !== 400 || invalidCreate.status !== 400 || created.status !== 200
    || markedRead.status !== 200 || missing.status !== 404 || readAll.status !== 200 || (await readAll.json()).updated !== 3
    || deleted.status !== 200 || (await deleted.json()).deleted !== 2 || deleteOne.status !== 200 || (await deleteOne.text()) !== ""
    || conversationList.status !== 200 || conversationDelete.status !== 200 || missingConversation.status !== 404
    || JSON.stringify(calls) !== JSON.stringify([
      ["notifications", { type: "FOLLOW", read: false, recipientId: 17 }, 0, 100],
      ["notification-create", { recipientId: 17, actorId: 8, type: "FOLLOW", relatedUserId: 8, reviewId: null }],
      ["notification-read", 42, true], ["notification-read", 99, false], ["notification-read-all", "REVIEW_LIKED", 17],
      ["notification-delete-all", { type: "FOLLOW", read: true, recipientId: 17 }], ["notification-delete", 42],
      ["conversations", 0, 100], ["conversation-delete", 7], ["conversation-delete", 99],
    ])) {
    throw new Error(`Admin communications contract changed: ${JSON.stringify({ calls, statuses: [unauthenticated.status, list.status, invalidFilter.status, invalidCreate.status, created.status, markedRead.status, missing.status, readAll.status, deleted.status, deleteOne.status, conversationList.status, conversationDelete.status, missingConversation.status] })}`);
  }
});

Deno.test("admin TMDB routes validate imports and preserve sync and discovery response contracts", async () => {
  const calls: unknown[] = [];
  const response = { movieId: 12, tmdbId: 120, title: "Synced", genresUpdated: 2, actorsUpdated: 3,
    directorsUpdated: 1, producersUpdated: 1, similarMoviesLinked: 4, trailerUpdated: true };
  const handler = authHandler({
    async searchAdminMovieTmdbCandidates(_user, movieId) { calls.push(["candidates", movieId]); return [{ tmdbId: 120, title: "Test Film", releaseDate: "2024-01-01", overview: null, posterUrl: null }]; },
    async syncAdminTmdbMovie(_user, input) { calls.push(["sync", input]); return response; },
    async syncAdminTmdbBatch(_user, inputs, syncSimilar) { calls.push(["batch", inputs, syncSimilar]); return { requested: inputs.length, succeeded: inputs.length, failed: 0, items: [] }; },
    async importAdminTmdb(_user, ids, syncSimilar) { calls.push(["import", ids, syncSimilar]); return { requested: ids.length, succeeded: ids.length, failed: 0, items: [] }; },
    async discoverAndImportAdminTmdb(_user, input) { calls.push(["discover", input]); return { page: input.page, totalPages: 3, totalResults: 2, discovered: 1, imports: { requested: 1, succeeded: 1, failed: 0, items: [] } }; },
  });
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "application/json" };
  const unauth = await authHandler({})(new Request("https://project.supabase.co/api/admin/movies/12/tmdb-sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tmdbId: 120 }) }));
  const unauthCandidates = await authHandler({})(new Request("https://project.supabase.co/api/admin/movies/12/tmdb-candidates"));
  const candidates = await handler(new Request("https://project.supabase.co/api/admin/movies/12/tmdb-candidates", { headers }));
  const invalidCandidates = await handler(new Request("https://project.supabase.co/api/admin/movies/0/tmdb-candidates", { headers }));
  const invalid = await handler(new Request("https://project.supabase.co/api/admin/movies/tmdb-import", { method: "POST", headers, body: JSON.stringify({ tmdbIds: [1, 1] }) }));
  const sync = await handler(new Request("https://project.supabase.co/api/admin/movies/12/tmdb-sync", { method: "POST", headers, body: JSON.stringify({ tmdbId: 120 }) }));
  const batch = await handler(new Request("https://project.supabase.co/api/admin/movies/tmdb-sync/batch", { method: "POST", headers, body: JSON.stringify({ movies: [{ movieId: 12, tmdbId: 120 }], syncSimilar: false }) }));
  const imported = await handler(new Request("https://project.supabase.co/api/admin/movies/tmdb-import", { method: "POST", headers, body: JSON.stringify({ tmdbIds: [120] }) }));
  const discovered = await handler(new Request("https://project.supabase.co/api/admin/movies/tmdb-import/discover", { method: "POST", headers, body: JSON.stringify({ page: 2, year: 2020, genreId: 18, minRating: 7, limit: 5 }) }));
  if (unauth.status !== 401 || unauthCandidates.status !== 401 || candidates.status !== 200 || (await candidates.json())[0]?.tmdbId !== 120 || invalidCandidates.status !== 400 || invalid.status !== 400 || sync.status !== 200 || JSON.stringify(await sync.json()) !== JSON.stringify(response)
    || batch.status !== 200 || imported.status !== 200 || discovered.status !== 200
    || JSON.stringify(calls) !== JSON.stringify([
      ["candidates", 12], ["sync", { movieId: 12, tmdbId: 120, syncSimilar: true }], ["batch", [{ movieId: 12, tmdbId: 120, syncSimilar: false }], false],
      ["import", [120], true], ["discover", { page: 2, year: 2020, genreId: 18, minRating: 7, limit: 5, syncSimilar: true }],
    ])) throw new Error(`TMDB route contract failed: ${JSON.stringify({ statuses: [unauth.status, unauthCandidates.status, candidates.status, invalidCandidates.status, invalid.status, sync.status, batch.status, imported.status, discovered.status], calls })}`);
});

Deno.test("admin TMDB candidate lookup preserves provider unavailable status", async () => {
  const handler = authHandler({
    async searchAdminMovieTmdbCandidates() { throw new RewindApiError(503, "TMDB integration is disabled"); },
  });
  const response = await handler(new Request("https://project.supabase.co/api/admin/movies/50/tmdb-candidates", {
    headers: { Authorization: "Bearer valid-token" },
  }));
  const body = await response.json();
  if (response.status !== 503 || body.message !== "TMDB integration is disabled") {
    throw new Error(`TMDB unavailable status was not preserved: ${JSON.stringify({ status: response.status, body })}`);
  }
});

Deno.test("admin announcement API validates bilingual copy and returns a delivery receipt", async () => {
  const calls: unknown[] = [];
  const campaign = { campaignId: 73, deliveredCount: 4 };
  const repository = {
    async getAdminAnnouncementAudienceCount() { calls.push(["audience"]); return 4; },
    async createAdminAnnouncement(_user: unknown, body: unknown) { calls.push(["send", body]); return campaign; },
  } as unknown as Partial<RewindApiRepository>;
  const handler = authHandler(repository);
  const headers = { Authorization: "Bearer valid-token", "Content-Type": "application/json" };
  const audience = await handler(new Request("https://project.supabase.co/api/admin/announcements/audience-count", { headers }));
  const blank = await handler(new Request("https://project.supabase.co/api/admin/announcements", {
    method: "POST", headers, body: JSON.stringify({ kind: "FEATURES", idempotencyKey: "2b7c60b7-5a99-4e81-b462-6be20a2f0387", titleUk: "  ", bodyUk: "текст", titleEn: "Title", bodyEn: "Body" }),
  }));
  const oversizedTitle = await handler(new Request("https://project.supabase.co/api/admin/announcements", {
    method: "POST", headers, body: JSON.stringify({ kind: "FEATURES", idempotencyKey: "2b7c60b7-5a99-4e81-b462-6be20a2f0387", titleUk: "T".repeat(121), bodyUk: "текст", titleEn: "Title", bodyEn: "Body" }),
  }));
  const oversized = await handler(new Request("https://project.supabase.co/api/admin/announcements", {
    method: "POST", headers, body: JSON.stringify({ kind: "FEATURES", idempotencyKey: "2b7c60b7-5a99-4e81-b462-6be20a2f0387", titleUk: "Заголовок", bodyUk: "x".repeat(1001), titleEn: "Title", bodyEn: "Body" }),
  }));
  const sent = await handler(new Request("https://project.supabase.co/api/admin/announcements", {
    method: "POST", headers, body: JSON.stringify({ kind: "UPDATES", idempotencyKey: "2b7c60b7-5a99-4e81-b462-6be20a2f0387", titleUk: ` ${"U".repeat(120)} `, bodyUk: ` ${"A".repeat(1000)} `, titleEn: ` ${"E".repeat(120)} `, bodyEn: ` ${"B".repeat(1000)} ` }),
  }));
  const unauthenticated = await authHandler({})(new Request("https://project.supabase.co/api/admin/announcements/audience-count"));
  if (audience.status !== 200 || JSON.stringify(await audience.json()) !== JSON.stringify({ count: 4 })
    || blank.status !== 400 || oversizedTitle.status !== 400 || oversized.status !== 400
    || sent.status !== 200 || JSON.stringify(await sent.json()) !== JSON.stringify(campaign)
    || unauthenticated.status !== 401
    || JSON.stringify(calls) !== JSON.stringify([
      ["audience"],
      ["send", { kind: "UPDATES", idempotencyKey: "2b7c60b7-5a99-4e81-b462-6be20a2f0387", titleUk: "U".repeat(120), bodyUk: "A".repeat(1000), titleEn: "E".repeat(120), bodyEn: "B".repeat(1000) }],
    ])) {
    throw new Error(`Admin announcement contract failed: ${JSON.stringify({ calls, statuses: [audience.status, blank.status, oversizedTitle.status, oversized.status, sent.status, unauthenticated.status] })}`);
  }
});

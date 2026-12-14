import { expect, test } from "@playwright/test";

// Controlled responses exercise fallback/media/focus states without publishing content.
const fallbackCases = [
  { routeLang: "en", articleLang: "uk", title: "Український текст без англійського перекладу", excerpt: "Український короткий опис.", content: "Повний український редакційний текст.", read: "Read", retry: "Retry", audioError: "Could not load podcast audio." },
  { routeLang: "uk", articleLang: "en", title: "English text awaiting a Ukrainian translation", excerpt: "An English editorial excerpt.", content: "The complete English editorial text.", read: "Читати", retry: "Спробувати ще", audioError: "Не вдалося завантажити аудіо подкасту." },
] as const;

function silentWav() {
  const samples = 2000;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(8000, 24);
  buffer.writeUInt32LE(16000, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  return buffer;
}

for (const fixture of fallbackCases) for (const moveFocus of [false, true]) {
  test(`journal marks ${fixture.articleLang} fallback text inside ${fixture.routeLang} UI and retries a media load failure${moveFocus ? " after focus moves" : ""}`, async ({ page, baseURL }) => {
    const audioUrl = new URL("/__e2e/journal-podcast.wav", baseURL).href;
    const article = {
      id: 920001, slug: "editorial-language-fixture", language: fixture.articleLang,
      category: "Community", title: fixture.title, excerpt: fixture.excerpt, content: fixture.content,
      coverUrl: null, audioUrl, publishedAt: "2026-10-01T12:00:00Z",
    };
    await page.route("**/api/journal/articles?*", route => route.fulfill({ json: { content: [article], totalPages: 1, totalElements: 1 } }));
    await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
    await page.route("**/api/journal/articles/editorial-language-fixture?*", route => route.fulfill({ json: article }));
    let audioRequests = 0;
    let releaseRetry = () => {};
    const retryReady = new Promise<void>(resolve => { releaseRetry = resolve; });
    let releaseSuccess = () => {};
    const successReady = new Promise<void>(resolve => { releaseSuccess = resolve; });
    await page.route(audioUrl, async route => {
      audioRequests += 1;
      const requestNumber = audioRequests;
      if (requestNumber === 2) await retryReady;
      if (requestNumber < 3) return route.fulfill({ status: 503, body: "Media temporarily unavailable" });
      await successReady;
      const wav = silentWav();
      const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? "");
      if (!range) return route.fulfill({ contentType: "audio/wav", body: wav });
      const start = Number(range[1]);
      const end = Math.min(Number(range[2] || wav.length - 1), wav.length - 1);
      return route.fulfill({
        status: 206, contentType: "audio/wav", body: wav.subarray(start, end + 1),
        headers: { "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${wav.length}` },
      });
    });

    await page.goto(`/${fixture.routeLang}/journal`);
    const heading = page.getByRole("heading", { name: fixture.title, level: 3 });
    await expect(heading).toHaveAttribute("lang", fixture.articleLang);
    await expect(page.getByText(fixture.excerpt, { exact: true })).toHaveAttribute("lang", fixture.articleLang);
    const readLink = page.getByRole("link", { name: fixture.read, exact: true });
    await expect(readLink).toHaveAttribute("href", `/${fixture.routeLang}/journal/${article.slug}`);
    expect(await readLink.evaluate(element => element.closest("[lang]")?.getAttribute("lang"))).toBe(fixture.routeLang);
    await readLink.click();

    await expect(page.getByRole("heading", { name: fixture.title, level: 1 })).toHaveAttribute("lang", fixture.articleLang);
    await expect(page.getByText(fixture.excerpt, { exact: true })).toHaveAttribute("lang", fixture.articleLang);
    await expect(page.getByText(fixture.content, { exact: true })).toHaveAttribute("lang", fixture.articleLang);
    const audio = page.locator("audio");
    await expect(audio).toHaveAttribute("src", audioUrl);
    await expect(page.getByRole("alert")).toContainText(fixture.audioError);
    const retry = page.getByRole("button", { name: fixture.retry, exact: true });
    await audio.evaluate(node => {
      node.dataset.loads = "0";
      node.addEventListener("loadstart", () => { node.dataset.loads = String(Number(node.dataset.loads) + 1); });
    });
    await retry.focus();
    try {
      await retry.press("Enter");
      await expect.poll(() => audioRequests).toBe(2);
      await expect(retry).toHaveAttribute("aria-busy", "true");
      await expect(retry).toBeFocused();
      await page.keyboard.press("Enter");
      expect(audioRequests).toBe(2);
    } finally {
      releaseRetry();
    }
    const repeatedRetry = page.getByRole("button", { name: fixture.retry, exact: true });
    await expect(repeatedRetry).toHaveAttribute("aria-busy", "false");
    await expect(repeatedRetry).toBeFocused();
    const nextLink = page.getByRole("contentinfo").getByRole("link").first();
    try {
      await repeatedRetry.press("Enter");
      await expect.poll(() => audioRequests).toBe(3);
      if (moveFocus) await nextLink.focus();
    } finally {
      releaseSuccess();
    }
    await expect.poll(() => audio.evaluate(element => (element as HTMLAudioElement).readyState)).toBeGreaterThanOrEqual(1);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(audio).toHaveAttribute("src", audioUrl);
    await expect(moveFocus ? nextLink : audio).toBeFocused();
    // Count media loads rather than the number of byte ranges requested.
    await expect(audio).toHaveAttribute("data-loads", "2");
    await expect(audio).toHaveJSProperty("paused", true);
  });
}

test("admin user detail focuses its heading and restores the exact triggering row or list heading", async ({ page }) => {
  const users = [1, 2].map(id => ({ id: 930000 + id, username: `focus-user-${id}`, displayName: `Focus reader ${id}`, email: `focus-user-${id}@example.invalid`, role: "USER", avatarUrl: null, isActive: true, isHq: false, createdAt: "2026-10-01T12:00:00Z" }));
  const emptyPage = { content: [], totalPages: 0, totalElements: 0 };
  const mutations: string[] = [];
  let hideSecond = false;
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const request = route.request();
    if (request.method() !== "GET") {
      mutations.push(request.url());
      return route.abort();
    }
    const url = new URL(request.url());
    if (url.pathname === "/api/users/me") return route.fulfill({ json: { id: 930100, username: "focus-admin", role: "ADMIN" } });
    if (url.pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (url.pathname === "/api/admin/dashboard") return route.fulfill({ json: { users: 2, activeUsers: 2, hqUsers: 0, movies: 0, reviews: 0, hiddenReviews: 0 } });
    if (url.pathname === "/api/admin/settings") return route.fulfill({ json: [] });
    if (url.pathname === "/api/admin/movies/tmdb-quality") return route.fulfill({ json: { totalMovies: 0, tmdbLinkedMovies: 0, completeTmdbMovies: 0, missingPoster: 0, missingBackdrop: 0, missingPlot: 0, missingRuntime: 0, missingTrailer: 0, missingTmdbRating: 0, missingOriginalLanguage: 0, linkedCoveragePercent: 0, metadataCompletenessPercent: 0 } });
    if (url.pathname === "/api/admin/users") return route.fulfill({ json: { content: url.searchParams.has("q") ? [] : hideSecond ? users.filter(user => user.id !== 930002) : users, totalPages: 1, totalElements: 2 } });
    const detail = url.pathname.match(/^\/api\/admin\/users\/(\d+)(\/overview)?$/);
    if (detail) return route.fulfill({ json: detail[2]
      ? { stats: { watched: 0, reviews: 0, ratings: 0, watchlist: 0, favorites: 0, comments: 0, likesReceived: 0, customLists: 0 }, adminHistory: [] }
      : users.find(user => user.id === Number(detail[1])) });
    return route.fulfill({ json: emptyPage });
  });

  await page.goto("/en/admin?view=users");
  const usersSection = page.getByRole("region", { name: "Users", exact: true });
  const secondRow = usersSection.locator("tbody tr").filter({ hasText: "Focus reader 2" });
  const trigger = secondRow.getByRole("button", { name: "View profile: Focus reader 2", exact: true });
  await expect(trigger).toHaveText("View profile");
  await trigger.focus();
  await trigger.press("Enter");
  const heading = page.locator("#admin-user-profile-title");
  await expect(heading).toHaveText("Focus reader 2");
  await expect(heading).toBeFocused();
  const detailPanel = page.locator("#admin-user-profile");
  await detailPanel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(/view=users/);

  await trigger.press("Enter");
  await expect(heading).toBeFocused();
  hideSecond = true;
  await detailPanel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(trigger).toHaveCount(0);
  await expect(usersSection.getByRole("heading", { name: "User List", exact: true, level: 2 })).toBeFocused();
  expect(mutations).toEqual([]);
});

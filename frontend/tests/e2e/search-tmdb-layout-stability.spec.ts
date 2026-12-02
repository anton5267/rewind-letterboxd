import { expect, test } from "@playwright/test";

const emptyMoviePage = { content: [], number: 0, size: 36, totalElements: 0, totalPages: 0 };
const tmdbResults = Array.from({ length: 8 }, (_, index) => ({
  tmdbId: 971000 + index,
  title: `Dune result ${index + 1}`,
  releaseDate: "2024-01-01",
  posterUrl: null,
  overview: "A search result with a short summary.",
}));

for (const width of [320, 412, 767, 768, 820, 821, 1100, 1101, 1280, 1600]) test(`empty catalog search keeps the TMDB section in place at ${width}px`, async ({ page }) => {
  let releaseCatalog!: () => void;
  let notifyCatalogRequest!: () => void;
  const catalogGate = new Promise<void>(resolve => { releaseCatalog = resolve; });
  const catalogRequested = new Promise<void>(resolve => { notifyCatalogRequest = resolve; });
  await page.addInitScript(() => {
    type Shift = { value: number; sources: { labelledBy: string | null }[] };
    const shifts: Shift[] = [];
    Object.defineProperty(window, "__rewindSearchLayoutShifts", { configurable: true, value: shifts });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries() as (PerformanceEntry & { hadRecentInput?: boolean; value?: number; sources?: { node?: Element }[] })[]) {
        if (entry.hadRecentInput) continue;
        shifts.push({ value: entry.value ?? 0, sources: (entry.sources ?? []).map(({ node }) => ({ labelledBy: node?.getAttribute("aria-labelledby") ?? null })) });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.route(url => new URL(url).pathname.startsWith("/api/"), async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me" || pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "catalog-layout-stability" } });
    if (pathname === "/api/genres") return route.fulfill({ json: [] });
    if (pathname === "/api/movies/search") {
      notifyCatalogRequest();
      await catalogGate;
      return route.fulfill({ json: emptyMoviePage });
    }
    if (pathname === "/api/tmdb/movies/search") return route.fulfill({ json: { content: [], page: 1, totalPages: 0, totalResults: 0 } });
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width, height: 823 });
  await page.goto("/uk/films?q=Interstellar");
  try {
    await catalogRequested;
    const tmdbSection = page.getByRole("region", { name: "Шукати серед фільмів TMDB" });
    await expect(tmdbSection.getByText("TMDB не знайшла фільмів за цим запитом.", { exact: true })).toBeVisible();
    const topWhileLoading = await tmdbSection.evaluate(element => element.getBoundingClientRect().top);
    releaseCatalog();
    await expect(page.getByText("Фільмів не знайдено.", { exact: true })).toBeVisible();
    await page.waitForTimeout(100);
    const topAfterLoading = await tmdbSection.evaluate(element => element.getBoundingClientRect().top);
    const shifts = await page.evaluate(() => (window as Window & { __rewindSearchLayoutShifts: { value: number; sources: { labelledBy: string | null }[] }[] }).__rewindSearchLayoutShifts);
    expect(Math.abs(topAfterLoading - topWhileLoading), JSON.stringify(shifts)).toBeLessThan(1);
    const tmdbSectionShifts = shifts.filter(shift => shift.sources.some(source => source.labelledBy === "tmdb-film-results-title"));
    expect(tmdbSectionShifts.reduce((total, shift) => total + shift.value, 0), JSON.stringify(shifts)).toBeLessThan(0.1);
  } finally {
    releaseCatalog();
  }
});

test("mobile TMDB search results do not shift when delayed results arrive", async ({ page }) => {
  let releaseTmdb!: () => void;
  let notifyTmdbRequest!: () => void;
  const tmdbGate = new Promise<void>(resolve => { releaseTmdb = resolve; });
  const tmdbRequested = new Promise<void>(resolve => { notifyTmdbRequest = resolve; });
  await page.addInitScript(() => {
    type Shift = { value: number; sources: { labelledBy: string | null }[] };
    const shifts: Shift[] = [];
    Object.defineProperty(window, "__rewindSearchLayoutShifts", { configurable: true, value: shifts });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries() as (PerformanceEntry & { hadRecentInput?: boolean; value?: number; sources?: { node?: Element }[] })[]) {
        if (entry.hadRecentInput) continue;
        shifts.push({ value: entry.value ?? 0, sources: (entry.sources ?? []).map(({ node }) => ({ labelledBy: node?.getAttribute("aria-labelledby") ?? null })) });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.route(url => new URL(url).pathname.startsWith("/api/"), async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "tmdb-layout-stability" } });
    if (pathname === "/api/genres") return route.fulfill({ json: [] });
    if (pathname === "/api/movies/search") return route.fulfill({ json: emptyMoviePage });
    if (pathname === "/api/tmdb/movies/search") {
      notifyTmdbRequest();
      await tmdbGate;
      return route.fulfill({ json: { content: tmdbResults, page: 1, totalPages: 1, totalResults: tmdbResults.length } });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 412, height: 823 });
  await page.goto("/uk/films?q=Dune");
  try {
    await tmdbRequested;
    await expect(page.getByText("Фільмів не знайдено.", { exact: true })).toBeVisible();
    await page.evaluate(() => (window as Window & { __rewindSearchLayoutShifts: unknown[] }).__rewindSearchLayoutShifts.splice(0));
    releaseTmdb();
    await expect(page.getByRole("heading", { name: "Dune result 1" })).toBeVisible();
    await page.waitForTimeout(150);
    const shifts = await page.evaluate(() => (window as Window & { __rewindSearchLayoutShifts: { value: number; sources: { labelledBy: string | null }[] }[] }).__rewindSearchLayoutShifts);
    const tmdbSectionShifts = shifts.filter(shift => shift.sources.some(source => source.labelledBy === "tmdb-film-results-title"));
    expect(tmdbSectionShifts.reduce((total, shift) => total + shift.value, 0), JSON.stringify(shifts)).toBeLessThan(0.1);
  } finally {
    releaseTmdb();
  }
});

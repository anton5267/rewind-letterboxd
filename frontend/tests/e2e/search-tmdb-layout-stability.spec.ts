import { expect, test } from "@playwright/test";

const emptyMoviePage = { content: [], number: 0, size: 36, totalElements: 0, totalPages: 0 };
const tmdbResults = Array.from({ length: 8 }, (_, index) => ({
  tmdbId: 971000 + index,
  title: `Dune result ${index + 1}`,
  releaseDate: "2024-01-01",
  posterUrl: null,
  overview: "A search result with a short summary.",
}));

test("Films catalogue poster images use lazy decoding below the fold", async ({ page }) => {
  const imageUrl = (id: number) => `https://image.tmdb.org/t/p/w185/poster-${id}.jpg`;
  const moviePage = {
    ...emptyMoviePage,
    content: Array.from({ length: 30 }, (_, index) => ({
      id: 880000 + index,
      title: `Catalog film ${index + 1}`,
      releaseDate: "2025-01-01",
      rating: 7.1,
      photoUrl: imageUrl(index + 1),
    })),
  };
  await page.route(url => new URL(url).pathname.startsWith("/api/"), route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me" || pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "film-posters-lazy" } });
    if (pathname === "/api/genres") return route.fulfill({ json: [] });
    if (pathname === "/api/movies/search") return route.fulfill({ json: moviePage });
    if (pathname === "/api/tmdb/movies/discover") return route.fulfill({ json: {
      content: Array.from({ length: 8 }, (_, index) => ({
        tmdbId: 990000 + index,
        title: `TMDB film ${index + 1}`,
        releaseDate: "2025-01-01",
        posterUrl: imageUrl(100 + index),
        overview: "A film overview.",
      })),
      page: 1,
      totalPages: 1,
      totalResults: 8,
    } });
    return route.fulfill({ json: [] });
  });
  await page.route("https://image.tmdb.org/**", route => route.fulfill({ contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/>" }));

  await page.setViewportSize({ width: 320, height: 823 });
  await page.goto("/uk/films");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#tmdb-discovery-panel article")).toHaveCount(8);
  const posters = await page.locator("main article img").evaluateAll(images =>
    images.map(image => ({ loading: image.getAttribute("loading"), decoding: image.getAttribute("decoding") })),
  );
  expect(posters).toHaveLength(38);
  expect(posters.every(poster => poster.loading === "lazy" && poster.decoding === "async"), JSON.stringify(posters)).toBe(true);
});

for (const width of [320, 412, 767, 768, 820, 821, 1100, 1101, 1280, 1600]) test(`empty catalog search keeps the TMDB section in place at ${width}px`, async ({ page }) => {
  let releaseCatalog!: () => void;
  let notifyCatalogRequest!: () => void;
  const catalogGate = new Promise<void>(resolve => { releaseCatalog = resolve; });
  const catalogRequested = new Promise<void>(resolve => { notifyCatalogRequest = resolve; });
  await page.addInitScript(() => {
    type Shift = { value: number };
    const shifts: Shift[] = [];
    Object.defineProperty(window, "__rewindSearchLayoutShifts", { configurable: true, value: shifts });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries() as (PerformanceEntry & { hadRecentInput?: boolean; value?: number; sources?: { node?: Element }[] })[]) {
        if (entry.hadRecentInput) continue;
        shifts.push({ value: entry.value ?? 0 });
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
    const tmdbSection = page.getByRole("region", { name: "Результати TMDB за запитом «Interstellar»" });
    await expect(tmdbSection.getByText("TMDB не знайшла фільмів за цим запитом.", { exact: true })).toBeVisible();
    const topWhileLoading = await tmdbSection.evaluate(element => element.getBoundingClientRect().top + window.scrollY);
    await page.evaluate(() => (window as Window & { __rewindSearchLayoutShifts: unknown[] }).__rewindSearchLayoutShifts.splice(0));
    releaseCatalog();
    await expect(page.getByText("У REWIND збігів немає.", { exact: true })).toBeVisible();
    await page.waitForTimeout(100);
    const topAfterLoading = await tmdbSection.evaluate(element => element.getBoundingClientRect().top + window.scrollY);
    const shifts = await page.evaluate(() => (window as Window & { __rewindSearchLayoutShifts: { value: number }[] }).__rewindSearchLayoutShifts);
    expect(Math.abs(topAfterLoading - topWhileLoading), JSON.stringify(shifts)).toBeLessThan(1);
    expect(shifts.reduce((total, shift) => total + shift.value, 0), JSON.stringify(shifts)).toBeLessThan(0.1);
  } finally {
    releaseCatalog();
  }
});

for (const width of [412, 1024]) test(`delayed catalog results keep TMDB discovery stationary at ${width}px`, async ({ page }) => {
  let releaseCatalog!: () => void;
  let notifyCatalogRequest!: () => void;
  const catalogGate = new Promise<void>(resolve => { releaseCatalog = resolve; });
  const catalogRequested = new Promise<void>(resolve => { notifyCatalogRequest = resolve; });
  await page.addInitScript(() => {
    const shifts: { value: number }[] = [];
    Object.defineProperty(window, "__rewindSearchLayoutShifts", { configurable: true, value: shifts });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries() as (PerformanceEntry & { hadRecentInput?: boolean; value?: number })[]) {
        if (!entry.hadRecentInput) shifts.push({ value: entry.value ?? 0 });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.route(url => new URL(url).pathname.startsWith("/api/"), async route => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname === "/api/users/me" || pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "catalog-results-layout" } });
    if (pathname === "/api/genres") return route.fulfill({ json: [] });
    if (pathname === "/api/tmdb/movies/discover") return route.fulfill({ json: { content: [], page: 1, totalPages: 0, totalResults: 0 } });
    if (pathname === "/api/movies/search") {
      notifyCatalogRequest();
      await catalogGate;
      const size = Number(searchParams.get("size") ?? 24);
      return route.fulfill({ json: {
        content: Array.from({ length: size }, (_, index) => ({
          id: 880000 + index,
          title: `Catalog film ${index + 1}`,
          releaseDate: "2025-01-01",
          rating: 7.1,
          photoUrl: null,
        })),
        number: 0,
        size,
        totalElements: size,
        totalPages: 1,
      } });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width, height: 823 });
  await page.goto("/uk/films");
  try {
    await catalogRequested;
    const tmdbSection = page.locator("#tmdb-discovery-panel");
    await expect(tmdbSection).toBeVisible();
    await expect(tmdbSection).toHaveAttribute("aria-busy", "false");
    const topWhileLoading = await tmdbSection.evaluate(element => element.getBoundingClientRect().top + window.scrollY);
    await page.evaluate(() => (window as Window & { __rewindSearchLayoutShifts: { value: number }[] }).__rewindSearchLayoutShifts.splice(0));
    releaseCatalog();
    await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
    await expect(page.locator("main article")).toHaveCount(width <= 820 ? 24 : 30);
    await page.waitForTimeout(100);
    const topAfterLoading = await tmdbSection.evaluate(element => element.getBoundingClientRect().top + window.scrollY);
    const shifts = await page.evaluate(() => (window as Window & { __rewindSearchLayoutShifts: { value: number }[] }).__rewindSearchLayoutShifts);
    expect(Math.abs(topAfterLoading - topWhileLoading), JSON.stringify(shifts)).toBeLessThan(1);
    expect(shifts.reduce((total, shift) => total + shift.value, 0), JSON.stringify(shifts)).toBeLessThan(0.1);
  } finally {
    releaseCatalog();
  }
});

test("fast TMDB cards wait for the local results before becoming interactive", async ({ page }) => {
  let releaseCatalog!: () => void;
  const catalogGate = new Promise<void>(resolve => { releaseCatalog = resolve; });
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/users/me" || path === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (path === "/api/movies/search") {
      await catalogGate;
      const content = Array.from({ length: 6 }, (_, index) => ({ id: index + 1, title: `Local ${index}`, photoUrl: null }));
      return route.fulfill({ json: { ...emptyMoviePage, content, totalElements: content.length, totalPages: 1 } });
    }
    if (path === "/api/tmdb/movies/search") return route.fulfill({ json: {
      content: tmdbResults, page: 1, totalPages: 1, totalResults: tmdbResults.length,
    } });
    return route.fulfill({ json: [] });
  });
  await page.setViewportSize({ width: 393, height: 852 });
  const first = page.locator("#tmdb-catalog-search-poster-971000");
  try {
    await page.goto("/uk/films?q=Dune");
    await expect(first).toBeAttached();
    await expect(first).toBeHidden();
  } finally {
    releaseCatalog();
  }
  await expect(page.locator("#film-result-film-1")).toBeVisible();
  await expect(first).toBeVisible();
  await first.click({ trial: true });
});

test("mobile TMDB search results do not shift when delayed results arrive", async ({ page }) => {
  let releaseTmdb!: () => void;
  let notifyTmdbRequest!: () => void;
  const tmdbGate = new Promise<void>(resolve => { releaseTmdb = resolve; });
  const tmdbRequested = new Promise<void>(resolve => { notifyTmdbRequest = resolve; });
  await page.addInitScript(() => {
    type Shift = { value: number };
    const shifts: Shift[] = [];
    Object.defineProperty(window, "__rewindSearchLayoutShifts", { configurable: true, value: shifts });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries() as (PerformanceEntry & { hadRecentInput?: boolean; value?: number; sources?: { node?: Element }[] })[]) {
        if (entry.hadRecentInput) continue;
        shifts.push({ value: entry.value ?? 0 });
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
    await expect(page.getByText("У REWIND збігів немає.", { exact: true })).toBeVisible();
    await page.evaluate(() => (window as Window & { __rewindSearchLayoutShifts: unknown[] }).__rewindSearchLayoutShifts.splice(0));
    releaseTmdb();
    await expect(page.getByRole("heading", { name: "Dune result 1" })).toBeVisible();
    await expect(page.locator('[id^="tmdb-catalog-search-poster-"]').first()).toBeInViewport({ ratio: 0.6 });
    await page.waitForTimeout(150);
    const shifts = await page.evaluate(() => (window as Window & { __rewindSearchLayoutShifts: { value: number }[] }).__rewindSearchLayoutShifts);
    expect(shifts.reduce((total, shift) => total + shift.value, 0), JSON.stringify(shifts)).toBeLessThan(0.1);
  } finally {
    releaseTmdb();
  }
});

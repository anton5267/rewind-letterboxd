import { expect, test, type Page } from "@playwright/test";

const movies = Array.from({ length: 12 }, (_, index) => ({
  id: 970001 + index, title: `Route transition film ${index + 1}`, releaseDate: "2001-01-01", photoUrl: null, rating: 4,
}));
const authorId = 970100;
const reviews = Array.from({ length: 8 }, (_, index) => ({
  id: 970200 + index, movieId: movies[0].id, movieTitle: movies[0].title,
  content: `Keyboard route review ${index + 1}. A complete review remains reachable from the profile.`, rating: 4,
}));
const emptyPage = { content: [], number: 0, size: 12, totalElements: 0, totalPages: 0, first: true, last: true };
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function fixture(page: Page, gate?: ReturnType<typeof deferred>, movieError = false, sameTitle = false) {
  const unexpectedWrites: string[] = [];
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const request = route.request(), url = new URL(request.url()), pathname = url.pathname;
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "route-test-csrf" }, headers: { "Set-Cookie": "XSRF-TOKEN=route-test-csrf; Path=/; SameSite=Lax" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (request.method() !== "GET") { unexpectedWrites.push(`${request.method()} ${pathname}`); return route.abort(); }
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/genres") return route.fulfill({ json: [{ id: 1, name: "Drama" }] });
    if (pathname === "/api/journal/articles/archive") return route.fulfill({ json: [] });
    if (pathname === "/api/journal/articles") return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
    if (pathname === "/api/movies/search") return route.fulfill({ json: { content: movies, number: Number(url.searchParams.get("page") ?? 0), size: 12, totalElements: 36, totalPages: 3 } });
    const details = pathname.match(/^\/api\/movies\/(\d+)\/details$/);
    if (details) {
      if (gate && Number(details[1]) !== movies[0].id) await gate.promise;
      if (movieError) return route.fulfill({ status: 503, json: {} });
      const movie = movies.find(item => item.id === Number(details[1]))!;
      return route.fulfill({ json: { ...movie, ...(sameTitle ? { title: "The same film title" } : {}), shortPlot: "A real screen transition should start with this film's metadata. ".repeat(15), backdropUrl: null, durationMinutes: 120, ageRating: "12+", trailerUrl: null, genres: [{ id: 1, name: "Drama" }], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: movies.slice(0, 8), myFlags: null } });
    }
    if (/^\/api\/movies\/\d+\/reviews$/.test(pathname)) return route.fulfill({ json: emptyPage });
    if (pathname === `/api/users/${authorId}/profile`) return route.fulfill({ json: { id: authorId, username: "route-reader", displayName: "Route reader", avatarUrl: null, hq: false, stats: { ratings: 1, reviews: reviews.length, watched: 1, watchlist: 0, favorites: 0 }, ratingDistribution: [{ rating: 4, count: 1 }], socialLinks: [], lists: [], recentReviews: reviews } });
    if (/^\/api\/reviews\/\d+$/.test(pathname)) {
      const review = reviews.find(item => item.id === Number(pathname.split("/").at(-1)))!;
      return route.fulfill({ json: { ...review, createdAt: "2026-10-20T10:00:00Z", author: { id: authorId, username: "route-reader", displayName: "Route reader", avatarUrl: null }, movie: { ...movies[0], backdropUrl: null, durationMinutes: 120, ageRating: "12+", trailerUrl: null }, likes: 0, likedBy: [] } });
    }
    return route.fulfill({ json: emptyPage });
  });
  return unexpectedWrites;
}

async function ready(page: Page, heading: string) {
  await expect(page.locator(heading)).toHaveCount(1);
  await expect(page.locator('#route-loading-title, main[aria-busy="true"], main [aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

async function startsAtContent(page: Page, selector: string) {
  const heading = page.locator(selector);
  await expect(heading).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  const bounds = await heading.boundingBox(), header = await page.getByRole("banner").boundingBox();
  expect(bounds!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
  expect(bounds!.y).toBeLessThan(page.viewportSize()!.height);
  expect(await heading.evaluate(element => getComputedStyle(element).outlineStyle)).toBe("solid");
}

test("returning to a changed recommendation list falls back to its heading", async ({ page }) => {
  const writes = await fixture(page);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto(`/en/films/${movies[0].id}`);
  await page.getByRole("link", { name: movies[7].title, exact: true }).click();
  await expect(page.locator("#movie-title")).toHaveText(movies[7].title);
  await page.route(`**/api/movies/${movies[0].id}/details`, route => route.fulfill({ json: {
    ...movies[0], genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [],
  } }));
  await page.goBack();
  await expect(page.locator("#movie-title")).toHaveText(movies[0].title);
  await expect(page.locator("#similar-title")).toBeFocused();
  await expect(page.locator("#similar-title")).toBeInViewport();
  expect(writes).toEqual([]);
});

test("returning to similar films restores the selected card through history and the film toolbar", async ({ page }) => {
  const writes = await fixture(page);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto(`/en/films/${movies[0].id}`);
  const card = page.getByRole("link", { name: movies[7].title, exact: true });
  for (const back of ["history", "toolbar", "history"]) {
    await card.focus();
    await card.press("Enter");
    await expect(page.locator("#movie-title")).toHaveText(movies[7].title);
    if (back === "history") await page.goBack();
    else {
      const gate = deferred();
      await page.route(`**/api/movies/${movies[0].id}/reviews?*`, async route => {
        await gate.promise;
        await route.fulfill({ json: emptyPage });
      }, { times: 1 });
      try {
        await page.getByRole("main").getByRole("link", { name: "Back to film", exact: true }).click();
        await expect(page.locator("#movie-title")).toHaveText(movies[0].title);
        await expect(page.locator('section[aria-labelledby="reviews-title"]')).toHaveAttribute("aria-busy", "true");
      } finally { gate.resolve(); }
    }
    await ready(page, "#movie-title");
    await expect(page.locator("#movie-title")).toHaveText(movies[0].title);
    await expect(card).toBeFocused();
    await expect(card).toBeInViewport({ ratio: 0.95 });
  }
  expect(writes).toEqual([]);
});

test("initial route readiness avoids forced layout reads while Home is loading", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 823 });
  await page.addInitScript(() => {
    const reads: string[] = [];
    Object.defineProperty(window, "__rewindRouteLayoutReads", { configurable: true, value: reads });
    const getClientRects = Element.prototype.getClientRects;
    Element.prototype.getClientRects = function (this: Element) {
      if (this instanceof HTMLElement && this.tagName === "MAIN") reads.push("main.getClientRects");
      return getClientRects.call(this);
    };
    const getBoundingClientRect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this instanceof HTMLElement && this.tagName === "MAIN") reads.push("main.getBoundingClientRect");
      return getBoundingClientRect.call(this);
    };
    const getComputedStyle = window.getComputedStyle;
    window.getComputedStyle = function (this: Window, element: Element, pseudoElt?: string | null) {
      const main = document.querySelector("main");
      if (main && (element === main || element.contains(main))) reads.push("route.getComputedStyle");
      return getComputedStyle.call(this, element, pseudoElt);
    };
  });
  await fixture(page);
  const homeGate = deferred();
  await page.route(/\/api\/movies\/search\?.*sort=newest/, async route => {
    await homeGate.promise;
    await route.fallback();
  });
  try {
    await page.goto("/en/home");
    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(1);
    const loadingReads = await page.evaluate(() => (window as Window & { __rewindRouteLayoutReads: string[] }).__rewindRouteLayoutReads);
    expect(loadingReads).toEqual([]);
  } finally {
    homeGate.resolve();
  }
  await ready(page, "#home-title");
  await expect(page.locator("main")).toHaveAttribute("data-rewind-route", "/en/home");
  const reads = await page.evaluate(() => (window as Window & { __rewindRouteLayoutReads: string[] }).__rewindRouteLayoutReads);
  expect(reads.filter(read => read.startsWith("main."))).toEqual([]);
});

test("a CSS-hidden ancestor does not commit the route or publish its title", async ({ page }) => {
  await fixture(page);
  await page.route("**/en/home", async route => {
    const response = await route.fetch();
    const html = await response.text();
    await route.fulfill({ response, body: html.replace("</head>", "<style>#root { display: none !important; }</style></head>") });
  });
  await page.goto("/en/home");
  await ready(page, "#home-title");

  await expect(page.locator("main")).not.toHaveAttribute("data-rewind-route", "/en/home");
  await expect(page).toHaveTitle("Rewind");

  await page.locator("#root").evaluate(root => root.style.setProperty("display", "block", "important"));
  await expect(page.locator("main")).toHaveAttribute("data-rewind-route", "/en/home");
  await expect(page).not.toHaveTitle("Rewind");
});

for (const width of [320, 1440]) {
  test(`movie Link Enter at ${width}px waits for loaded content and preserves Back/filter/query state`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    const gate = deferred();
    const writes = await fixture(page, gate);
    const initialRoute = "/en/films?year=2001&page=1&sort=title_asc";
    try {
      await page.goto(initialRoute);
      await ready(page, "#films-page-title");
      await expect(page.locator("#films-page-title")).not.toBeFocused();
      const film = page.getByRole("region", { name: "Films" }).locator("article > a").last();
      await film.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
      await film.focus();
      const before = await page.evaluate(() => scrollY);
      expect(before).toBeGreaterThan(100);
      await film.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/en/films/${movies.at(-1)!.id}$`));
      await expect(page.locator('main[aria-busy="true"]')).toHaveCount(1);
      expect(await page.evaluate(() => document.activeElement?.id)).not.toMatch(/films-page-title|movie-state-title|route-loading-title/);
      gate.resolve();
      await ready(page, "#movie-title");
      await startsAtContent(page, "#movie-title");

      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`${initialRoute.replaceAll("?", "\\?")}$`));
      await ready(page, "#films-page-title");
      await expect.poll(async () => Math.abs(await page.evaluate(() => scrollY) - before)).toBeLessThanOrEqual(2);
      await expect(page.locator("#film-search-year")).toHaveValue("2001");
      await expect(page.locator("#film-search-sort")).toHaveValue("title_asc");

      if (width === 320) await page.getByRole("button", { name: "Filters", exact: true }).click();
      await page.locator("#film-search-year").fill("2002");
      if (width >= 1400) {
        // Desktop filters apply as soon as a valid value changes. Let that URL
        // update/data reload settle before checking keyboard submit behavior.
        await expect(page).toHaveURL(/year=2002/);
        await ready(page, "#films-page-title");
      }
      const apply = page.locator('#film-filter-controls button[type="submit"]');
      if (width === 320) {
        await apply.focus();
        await apply.press("Enter");
        await expect(page).toHaveURL(/year=2002/);
        await ready(page, "#films-page-title");
        await expect(apply).toBeFocused();
      } else {
        // The desktop frame applies valid filters immediately and hides the
        // mobile-only submit button; keyboard focus stays on the changed field.
        await expect(page).toHaveURL(/year=2002/);
        await ready(page, "#films-page-title");
        await expect(page.locator("#film-search-year")).toBeFocused();
      }
      await expect(page.locator("#films-page-title")).not.toBeFocused();
      expect(writes).toEqual([]);
    } finally { gate.resolve(); }
  });

  test(`expanded profile review link at ${width}px focuses the new screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    const writes = await fixture(page);
    await page.goto(`/en/users/${authorId}`);
    await ready(page, "#public-profile-title");
    await page.getByRole("button", { name: "View all : Recent reviews" }).click();
    const link = page.locator(`main a[href="/en/reviews/${reviews.at(-1)!.id}"]`).first();
    await link.scrollIntoViewIfNeeded();
    await link.focus();
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100);
    await link.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/en/reviews/${reviews.at(-1)!.id}$`));
    await ready(page, "#review-title");
    await startsAtContent(page, "#review-title");
    expect(writes).toEqual([]);
  });
}

test("a slow route does not close an account menu the visitor just opened", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const gate = deferred();
  await fixture(page, gate);
  try {
    await page.goto("/en/films");
    await ready(page, "#films-page-title");
    const film = page.getByRole("region", { name: "Films" }).locator("article > a").last();
    await film.click();
    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(1);
    const account = page.getByRole("banner").getByRole("button", { name: "Account", exact: true });
    await account.click();
    await expect(account).toHaveAttribute("aria-expanded", "true");
    gate.resolve();
    await ready(page, "#movie-title");
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(account).toBeFocused();
    await expect(account).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(account).toHaveAttribute("aria-expanded", "false");
    await expect(account).toBeFocused();
  } finally { gate.resolve(); }
});

test("an unavailable film focuses its loaded error main instead of the hidden state heading", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const writes = await fixture(page, undefined, true);
  await page.goto("/en/films");
  await ready(page, "#films-page-title");
  const link = page.getByRole("region", { name: "Films" }).locator("article > a").last();
  await link.focus();
  await link.press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("main")).toBeFocused();
  await expect(page.locator("#movie-state-title")).not.toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeFocused();
  expect(writes).toEqual([]);
});

for (const delayed of [false, true]) {
  test(`reused film Details with the same heading resets after a ${delayed ? "delayed" : "fast"} response`, async ({ page }) => {
    await page.setViewportSize({ width: delayed ? 320 : 1440, height: 700 });
    const gate = delayed ? deferred() : undefined;
    const writes = await fixture(page, gate, false, true);
    try {
      await page.goto(`/en/films/${movies[0].id}`);
      await ready(page, "#movie-title");
      await expect(page.locator("#movie-title")).toHaveText("The same film title");
      const similar = page.locator(`main a[href="/en/films/${movies[1].id}"]`).first();
      await similar.scrollIntoViewIfNeeded();
      await similar.focus();
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100);
      await similar.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/en/films/${movies[1].id}$`));
      if (gate) {
        await expect(page.locator('main[aria-busy="true"]')).toHaveCount(1);
        gate.resolve();
      }
      await ready(page, "#movie-title");
      await expect(page.locator("main")).toHaveAttribute("data-rewind-route", `/en/films/${movies[1].id}`);
      await expect(page.locator(`#film-similar-${movies[1].id}`)).toHaveCount(0);
      await expect(page.locator(`#film-similar-${movies[0].id}`)).toBeVisible();
      await expect(page.locator("#movie-title")).toHaveText("The same film title");
      await startsAtContent(page, "#movie-title");
      expect(writes).toEqual([]);
    } finally { gate?.resolve(); }
  });
}

test("mobile menu Escape restores its trigger while screen navigation settles on the new heading", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const writes = await fixture(page);
  await page.goto("/en/journal");
  await ready(page, "#journal-page-title");
  const menu = page.getByRole("banner").getByRole("button", { name: "Menu", exact: true });
  await menu.click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.press("Enter");
  const login = page.getByRole("navigation", { name: "More navigation", exact: true }).getByRole("link", { name: "Log in", exact: true });
  await login.focus();
  await login.press("Enter");
  await ready(page, "#login-page-title");
  await startsAtContent(page, "#login-page-title");
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.locator("#login-page-title")).toBeFocused();
  expect(writes).toEqual([]);
});

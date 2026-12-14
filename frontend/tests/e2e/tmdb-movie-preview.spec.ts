import { expect, test } from "@playwright/test";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

const movie = {
  tmdbId: 550, imdbId: "tt0137523", originalLanguage: "en", title: "Fight Club", runtime: 139,
  releaseDate: "1999-10-15", overview: "An insomniac office worker meets a soap salesman.",
  posterUrl: "https://image.tmdb.org/t/p/w500/poster.jpg", backdropUrl: "https://image.tmdb.org/t/p/original/backdrop.jpg",
  trailerUrl: "https://www.youtube.com/watch?v=SUXWAEX2jlg", voteAverage: 8.4, voteCount: 28000,
  genres: [{ tmdbId: 18, name: "Drama" }], cast: [{ tmdbId: 819, name: "Edward Norton", photoUrl: null, characterName: "The Narrator", castOrder: 0 }],
  directors: [{ tmdbId: 7467, name: "David Fincher", photoUrl: null }], producers: [], similarTmdbIds: [],
};

for (const lang of ["uk", "en"] as const) test(`TMDB credits keep full names, roles and filmography links in ${lang}`, async ({ page }) => {
  const cast = Array.from({ length: 20 }, (_, i) => ({
    ...movie.cast[0], tmdbId: i === 19 ? 0 : 819 + i, castOrder: i,
    name: i === 0 ? "Edward Norton" : `VeryLongUnbrokenPerformerName${i}`,
    characterName: "The Narrator and a second credited character",
  }));
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/tmdb/movies/550") return route.fulfill({ json: {
      ...movie, cast, posterUrl: null, backdropUrl: null,
      producers: [{ tmdbId: 7, name: "Test producer" }],
    } });
    if (path === "/api/users/me" || path === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: [] });
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(`/${lang}/films/?tmdb=550`);
  const section = page.locator('section[aria-labelledby="tmdb-cast-title"]');
  const cards = section.getByRole("listitem");
  await expect(cards).toHaveCount(12);
  const toggle = section.getByRole("button");
  await expect(toggle).toHaveAccessibleName(/20/);
  await toggle.press("Enter");
  await expect(cards).toHaveCount(20);
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Tab");
  const actor = cards.first().getByRole("link", { name: /Edward Norton/ });
  await expect(actor).toBeFocused();
  const locale = lang === "uk" ? "uk-UA" : "en-US";
  for (const [link, id] of [[actor, 819], [page.getByRole("link", { name: /David Fincher/ }), 7467],
    [page.getByRole("link", { name: /Test producer/ }), 7]] as const) {
    await expect(link).toHaveAttribute("href", `https://www.themoviedb.org/person/${id}?language=${locale}`);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  }
  await expect(cards.last().getByRole("link")).toHaveCount(0);
  await expect(cards.last()).toContainText(cast[19].name);
  for (const width of [320, 393, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await section.locator('span[class*="personName"], span[class*="character"]').evaluateAll(nodes =>
      nodes.filter(node => node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1)
        .map(node => node.textContent))).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.press("Space");
  await expect(cards).toHaveCount(12);
  await expect(toggle).toBeFocused();
});

test("phone TMDB synopsis and trailer use the full space below the poster", async ({ page }) => {
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/tmdb/movies/550") return route.fulfill({ json: {
      ...movie, title: "AnExceptionallyLongUnbrokenMovieTitle", overview: movie.overview.repeat(6),
      posterUrl: null, backdropUrl: null,
    } });
    if (path === "/api/users/me" || path === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: {} });
  });
  await page.goto("/uk/films/?q=Fight&tmdb=550");
  for (const width of [320, 393, 600]) {
    await page.setViewportSize({ width, height: 852 });
    const overview = await page.getByText(movie.overview.repeat(6), { exact: true }).boundingBox();
    const poster = await page.locator('article [class*="posterWrap"]').boundingBox();
    expect(overview!.width).toBeGreaterThanOrEqual(width - 76);
    expect(overview!.y).toBeGreaterThan(poster!.y + poster!.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const trailer = page.locator('article a[href*="youtube.com"]');
    await trailer.click({ trial: true });
    expect((await trailer.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.evaluate(() => scrollTo(0, 0));
  }
});

test("TMDB preview opens from a shareable catalog URL for static hosts", async ({ page }) => {
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/site/config", route => route.fulfill({ json: { defaultLocale: "uk", journalEnabled: true, maintenanceMode: false, siteName: "REWIND" } }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "tmdb-query-preview" } }));
  await page.route("**/api/*/unread-count", route => route.fulfill({ json: { count: 0 } }));
  await page.route("**/api/genres", route => route.fulfill({ json: [] }));
  await page.route("**/api/movies/search**", route => route.fulfill({ json: { content: [], number: 0, size: 36, totalPages: 0, totalElements: 0 } }));
  await page.route("**/api/tmdb/movies/discover**", route => route.fulfill({ json: { content: [], page: 1, totalPages: 0, totalResults: 0 } }));
  await page.route("**/api/tmdb/movies/550?**", route => route.fulfill({ json: movie }));

  await page.goto("/uk/films?tmdb=550");

  await expect(page.getByRole("heading", { name: "Fight Club", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Оцінки на IMDb", exact: true })).toHaveAttribute("href", "https://www.imdb.com/title/tt0137523/ratings/");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (value: string) => { document.body.dataset.clipboard = value; } },
    });
  });
  await page.getByRole("button", { name: "Поділитися", exact: true }).click({ timeout: 5000 });
  await expect(page.locator("body")).toHaveAttribute("data-clipboard", new URL("/uk/films/tmdb/550/", page.url()).href);
  await expect(page.getByRole("status").filter({ hasText: "Посилання скопійовано." })).toBeVisible();
  const signIn = page.getByRole("link", { name: "Увійти, щоб додати фільм", exact: true });
  await expect(signIn).toHaveAttribute("href", "/uk/login");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
  await signIn.click();
  expect(await page.evaluate(() => window.history.state?.usr?.returnTo)).toBe("/uk/films?tmdb=550");
});

test("TMDB preview is localized, readable without account and imports only after explicit action", async ({ page }) => {
  const writes: string[] = [];
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/site/config", route => route.fulfill({ json: { defaultLocale: "uk", journalEnabled: true, maintenanceMode: false, siteName: "REWIND" } }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "preview-csrf" } }));
  await page.route("**/api/*/unread-count", route => route.fulfill({ json: { count: 0 } }));
  await page.route("**/api/tmdb/movies/550?**", route => route.fulfill({ json: movie }));
  await page.route("**/api/tmdb/movies/import", route => { writes.push(route.request().method()); return route.fulfill({ json: { movieId: 77, title: movie.title } }); });

  await page.setViewportSize({ width: 320, height: 780 });
  const backdropRequests: string[] = [];
  await page.route(/image\.tmdb\.org\/t\/p\/[^/]+\/backdrop\.jpg$/, route => {
    backdropRequests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" />' });
  });
  await page.goto("/uk/films/tmdb/550");
  await expect(page.getByRole("heading", { name: "Fight Club", exact: true })).toBeVisible();
  await expect.poll(() => backdropRequests).toEqual(["/t/p/w780/backdrop.jpg"]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => backdropRequests).toEqual(["/t/p/w780/backdrop.jpg", "/t/p/w1280/backdrop.jpg"]);
  await page.setViewportSize({ width: 320, height: 780 });
  await expect(page.getByText("An insomniac office worker meets a soap salesman.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Оцінки на IMDb", exact: true })).toHaveAttribute("href", "https://www.imdb.com/title/tt0137523/ratings/");
  await expect.soft(page.locator('meta[name="description"]')).toHaveAttribute("content", movie.overview);
  const footerLogo = await page.locator('footer img[alt="REWIND"]').evaluate(image => ({
    naturalRatio: image.naturalWidth / image.naturalHeight,
    renderedRatio: image.getBoundingClientRect().width / image.getBoundingClientRect().height,
  }));
  expect.soft(Math.abs(footerLogo.naturalRatio - footerLogo.renderedRatio)).toBeLessThan(0.02);
  const signIn = page.getByRole("link", { name: "Увійти, щоб додати фільм", exact: true });
  await expect(signIn).toHaveAttribute("href", "/uk/login");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await signIn.click();
  await expect(page).toHaveURL(/\/uk\/login$/);
  await expect(page.locator('meta[name="description"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.history.state?.usr?.returnTo)).toBe("/uk/films/tmdb/550");
  await page.getByRole("main").locator('a[href="/uk/forgot-password"]').click();
  await expect(page).toHaveURL("/uk/forgot-password");
  expect(await page.evaluate(() => window.history.state?.usr?.returnTo)).toBe("/uk/films/tmdb/550");
  expect(writes).toEqual([]);
});

test("TMDB preview hides the IMDb link for missing or malformed identifiers", async ({ page }) => {
  let imdbId: string | null = null;
  await page.route("**/api/tmdb/movies/550?**", route => route.fulfill({ json: { ...movie, imdbId } }));
  await page.goto("/en/films/tmdb/550");
  await expect(page.getByRole("heading", { name: "Fight Club", exact: true })).toBeVisible();
  const imdb = page.getByRole("link", { name: "Ratings on IMDb", exact: true });
  await expect(imdb).toHaveCount(0);
  imdbId = "tt0137523/invalid";
  await page.reload();
  await expect(page.getByRole("heading", { name: "Fight Club", exact: true })).toBeVisible();
  await expect(imdb).toHaveCount(0);
});

test("TMDB preview preserves keyboard focus through repeated failure and recovery", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/site/config", route => route.fulfill({ json: { defaultLocale: "en", journalEnabled: true, maintenanceMode: false, siteName: "REWIND" } }));
  await page.route("**/api/*/unread-count", route => route.fulfill({ json: { count: 0 } }));
  await page.route("**/api/tmdb/movies/550?**", route => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: { message: "TMDB movie preview is unavailable" } });
    return attempts === 2
      ? route.fulfill({ status: 404, json: { message: "TMDB movie not found" } })
      : route.fulfill({ json: movie });
  });
  await page.goto("/en/films/tmdb/550?q=Fight+Club&year=1999");
  const retry = page.getByRole("button", { name: "Retry", exact: true });
  await expect(retry).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(/Could not load this film from TMDB/);
  await expect(page.getByRole("link", { name: /back to film catalog/i })).toHaveAttribute("href", "/en/films?q=Fight+Club&year=1999");
  await retry.focus();
  await retry.press("Enter");
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByRole("alert")).toHaveText(/This film was not found on TMDB/);
  await expect(page.getByRole("heading", { level: 1, name: "This film was not found on TMDB." })).toBeVisible();
  await expect(page).toHaveTitle("This film was not found on TMDB. | REWIND");
  await expect(retry).toBeFocused();
  await retry.press("Enter");
  const heading = page.getByRole("heading", { name: "Fight Club", exact: true });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  expect(attempts).toBe(3);

  await page.goto("/en/films?tmdb=invalid&q=Fight+Club&year=1999");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(retry).toHaveCount(0);
  await expect(page.getByRole("link", { name: /back to film catalog/i })).toHaveAttribute("href", "/en/films?q=Fight+Club&year=1999");
  expect(attempts).toBe(3);
});

for (const [locale, label] of [["uk", "Відкрити в REWIND"], ["en", "Open in REWIND"]] as const) {
  test(`TMDB preview opens the published REWIND card after a provider 404 in ${locale}`, async ({ page }) => {
    await page.route(url => appApiPath(url.pathname) !== "", route => {
      const path = appApiPath(new URL(route.request().url()).pathname);
      if (route.request().method() !== "GET") throw new Error("Opening an existing film must not import it");
      if (path === "/api/tmdb/movies/1608982") return route.fulfill({ status: 404, json: { message: "TMDB movie not found", rewindMovieId: 19 } });
      if (path === "/api/movies/19/details") return route.fulfill({ json: {
        id: 19, title: "From the Ashes: The Pit", genres: [], actors: [], directors: [], producers: [],
        externalRatings: [], similarMovies: [], myFlags: null,
      } });
      return route.fulfill({ status: 401, json: {} });
    });

    const query = "q=From+the+Ashes&year=2026";
    await page.goto(`/${locale}/films?tmdb=1608982&${query}`);
    const link = page.getByRole("link", { name: label, exact: true });
    await expect(link).toBeVisible();
    await expect(page.getByRole("alert")).toContainText(locale === "uk" ? "Цей фільм не знайдено в TMDB." : "This film was not found on TMDB.");
    await link.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/${locale}/films/19/?$`));
    await expect(page.getByRole("heading", { name: "From the Ashes: The Pit", level: 1 })).toBeVisible();
    await expect(page.locator(`main a[href="/${locale}/films?${query}"]`).first()).toBeVisible();
  });
}

for (const source of ["search", "discovery"] as const) {
  test(`TMDB ${source} keeps the chosen film through login and a failed watchlist addition`, async ({ page, context }) => {
    await installHostedAuthFixture(context);
    let signedIn = false;
    const writes: unknown[] = [];
    const candidates = Array.from({ length: 10 }, (_, index) => ({
      ...movie, title: `Film ${index}`, tmdbId: 541 + index, posterUrl: null, backdropUrl: null,
    }));
    await page.route(url => appApiPath(url.pathname) !== "", route => {
      const request = route.request();
      const path = appApiPath(new URL(request.url()).pathname);
      if (path === "/api/auth/login") {
        signedIn = true;
        return route.fulfill({ status: 204 });
      }
      if (path === "/api/auth/csrf") return route.fulfill({ json: { token: "fixture" } });
      if (path === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
      if (path === "/api/users/me") return signedIn || request.headers().authorization
        ? route.fulfill({ json: { id: 7, username: "fixture", role: "USER" } })
        : route.fulfill({ status: 401, json: {} });
      if (path === "/api/movies/search") return route.fulfill({ json: { content: [], number: 0, totalPages: 0, totalElements: 0 } });
      if (path === "/api/tmdb/movies/search" || path === "/api/tmdb/movies/discover")
        return route.fulfill({ json: { content: candidates, page: 1, totalPages: 1, totalResults: candidates.length } });
      if (path === "/api/tmdb/movies/550") return route.fulfill({ json: candidates[9] });
      if (path === "/api/tmdb/movies/import") {
        writes.push(request.postDataJSON());
        return writes.length === 1 ? route.fulfill({ status: 503, json: {} })
          : route.fulfill({ json: { movieId: 77, title: "Film 9" } });
      }
      return route.fulfill({ json: [] });
    });
    await page.setViewportSize({ width: 393, height: 760 });
    const catalog = source === "search" ? "/en/films?q=Film&year=1999" : "/en/films?tmdbYear=1999";
    await page.goto(catalog);
    const card = page.locator("article").filter({ has: page.locator(`#tmdb-catalog-${source}-poster-550`) });
    await card.getByRole("link", { name: "Log in" }).click();
    await page.getByRole("button", { name: "Return", exact: true }).click();
    await expect(page).toHaveURL(catalog);
    await expect(card.locator("h3 a")).toBeFocused();
    await card.getByRole("link", { name: "Log in" }).click();
    await page.getByLabel("Email", { exact: true }).fill("fixture@example.invalid");
    await page.getByLabel("Password", { exact: true }).fill("fixture-password-only");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(catalog + "&tmdb=550");
    await expect(page.locator("#tmdb-preview-title")).toHaveText("Film 9");
    expect(writes).toEqual([]);
    await page.getByRole("link", { name: /back to film catalog/i }).click();
    await expect(page).toHaveURL(catalog);
    await expect(card.locator("h3 a")).toBeFocused();
    const add = card.getByRole("button", { name: "Add to my Watchlist" });
    await add.press("Enter");
    await expect(card.getByRole("alert")).toBeInViewport();
    await expect(add).toBeFocused();
    await expect(add).toBeInViewport();
    await add.press("Enter");
    await expect(page).toHaveURL(/\/en\/films\/77\/?$/);
    expect(writes).toEqual([{ tmdbId: 550, addToWatchlist: true }, { tmdbId: 550, addToWatchlist: true }]);
  });
}

test("signed-in user can retry an explicit TMDB import with the keyboard", async ({ page }) => {
  await installHostedAuthFixture(page.context());
  await seedHostedAuthSession(page.context());
  const writes: unknown[] = [];
  await page.route(url => appApiPath(url.pathname) !== "", async route => {
    const url = new URL(route.request().url());
    const pathname = appApiPath(url.pathname);
    if (pathname === "/api/site/config") return route.fulfill({ json: { defaultLocale: "en", journalEnabled: true, maintenanceMode: false, siteName: "REWIND" } });
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 11, username: "member", role: "USER", displayName: "Member", isActive: true } });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "tmdb-import-csrf" } });
    if (pathname.includes("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/tmdb/movies/550") return route.fulfill({ json: movie });
    if (pathname === "/api/tmdb/movies/import") {
      writes.push(route.request().postDataJSON());
      if (writes.length === 1) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { movieId: 77, title: movie.title } });
    }
    return route.fulfill({ status: 404, json: { message: `Fixture not found: ${pathname}` } });
  });

  await page.goto("/en/films/tmdb/550");
  await expect(page.getByRole("heading", { name: "Fight Club", exact: true })).toBeVisible();
  const add = page.getByRole("button", { name: "Add to my Watchlist", exact: true });
  await add.press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(add).toBeFocused();
  await add.press("Enter");
  await expect(page).toHaveURL(/\/en\/films\/77$/);
  expect(writes).toEqual([{ tmdbId: 550, addToWatchlist: true }, { tmdbId: 550, addToWatchlist: true }]);
});

for (const fromPreview of [true, false]) test(`a delayed TMDB addition respects ${fromPreview ? "a return to the filtered catalog" : "a new catalog query"}`, async ({ page, context }) => {
  await installHostedAuthFixture(context);
  await seedHostedAuthSession(context);
  let releaseImport!: () => void;
  const importGate = new Promise<void>(resolve => { releaseImport = resolve; });
  const writes: unknown[] = [];
  await page.route(url => appApiPath(url.pathname) !== "", async route => {
    const request = route.request();
    const pathname = appApiPath(new URL(request.url()).pathname);
    if (pathname === "/api/site/config") return route.fulfill({ json: { defaultLocale: "en", journalEnabled: true, maintenanceMode: false, siteName: "REWIND" } });
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 11, username: "member", role: "USER" } });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "tmdb-import-csrf" } });
    if (pathname.includes("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/tmdb/movies/550") return route.fulfill({ json: movie });
    if (pathname === "/api/tmdb/movies/import") {
      writes.push(request.postDataJSON());
      await importGate;
      return route.fulfill({ json: { movieId: 77, title: movie.title } });
    }
    if (pathname === "/api/movies/search") return route.fulfill({ json: { content: [], number: 0, size: 36, totalPages: 0, totalElements: 0 } });
    if (pathname === "/api/tmdb/movies/search") return route.fulfill({ json: { content: [movie], page: 1, totalPages: 1, totalResults: 1 } });
    return route.fulfill({ json: [] });
  });

  const catalog = "/en/films?q=Fight+Club&year=1999";
  await page.goto(fromPreview ? `${catalog}&tmdb=550` : catalog);
  const isImport = (url: string) => appApiPath(new URL(url).pathname) === "/api/tmdb/movies/import";
  try {
    const addToWatchlist = page.getByRole("button", { name: "Add to my Watchlist", exact: true });
    if (fromPreview) {
      await addToWatchlist.focus();
      await page.keyboard.press("Enter");
    } else {
      await addToWatchlist.click();
    }
    await expect.poll(() => writes.length).toBe(1);
    if (fromPreview) {
      const importing = page.getByRole("main").locator("button[aria-busy='true']");
      await expect(importing).toBeFocused();
      await page.keyboard.press("Enter");
      await page.getByRole("link", { name: /back to film catalog/i }).click();
      await expect(page).toHaveURL(catalog);
    } else {
      const query = page.getByRole("textbox", { name: "Search films", exact: true });
      await query.fill("Arrival");
      await query.press("Enter");
      await expect(page).toHaveURL(/q=Arrival/);
    }
    const destination = page.url();
    const response = page.waitForResponse(result => isImport(result.url()));
    releaseImport();
    await (await response).finished();
    await expect(page.waitForURL("**/films/77", { timeout: 1500 })).rejects.toThrow(/timeout/i);
    await expect(page).toHaveURL(destination);
    expect(writes).toEqual([{ tmdbId: 550, addToWatchlist: true }]);
  } finally {
    releaseImport();
  }
});

import { expect, test } from "@playwright/test";

const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 12 };

test("featured list loading skeleton respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css", route => route.fulfill({ contentType: "text/css", body: "" }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "reduced-motion" } }));
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/users/popular-reviewers**", route => route.fulfill({ json: [] }));
  await page.route("**/api/tags/popular**", route => route.fulfill({ json: [] }));
  await page.route("**/api/lists/public/featured**", async route => {
    await new Promise(resolve => setTimeout(resolve, 4_000));
    await route.fulfill({ json: emptyPage });
  });

  await page.goto("/en/lists/discover?feed=featured", { waitUntil: "domcontentloaded", timeout: 8_000 });
  const skeleton = page.locator('[class*="featuredCategorySections"] [class*="skeleton"]').first();
  await expect(skeleton).toBeVisible();
  await expect.poll(() => skeleton.evaluate(element => getComputedStyle(element).animationName)).toBe("none");
});

async function installCommonResponses(page: import("@playwright/test").Page, featuredResponse: unknown) {
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "featured-empty-state" } }));
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/users/popular-reviewers**", route => route.fulfill({ json: [] }));
  await page.route("**/api/tags/popular**", route => route.fulfill({ json: [] }));
  await page.route("**/api/lists/public/featured**", route => route.fulfill({ json: featuredResponse }));
}

test("featured lists shows the localized TMDB fallback when no featured lists exist", async ({ page }) => {
  await installCommonResponses(page, emptyPage);
  await page.route("**/api/tmdb/movies/discover**", route => route.fulfill({ json: { content: [], page: 1, totalPages: 0, totalResults: 0 } }));
  const main = page.getByRole("main");
  for (const [locale, expectedCopy] of [
    ["uk", "TMDB зараз не повернула популярних фільмів."],
    ["en", "TMDB has no popular films to show right now."],
  ]) {
    await page.goto(`/${locale}/lists/discover?feed=featured`);
    await expect(main).toHaveAttribute("aria-busy", "false");
    await expect(main.getByText(expectedCopy, { exact: true })).toBeVisible();
    await expect(main.locator('section[class*="featuredCategorySection"]')).toHaveCount(0);
    await expect(main.getByText(locale === "uk" ? "Публічних списків поки немає." : "No public lists yet.", { exact: true })).toHaveCount(0);
  }
});

test("TMDB fallback opens a shareable film URL and returns focus to the selected card", async ({ page }) => {
  await installCommonResponses(page, emptyPage);
  await page.route("**/api/site/config", route => route.fulfill({ json: { defaultLocale: "en", journalEnabled: true, maintenanceMode: false, siteName: "REWIND" } }));
  await page.route("**/api/tmdb/movies/discover**", route => route.fulfill({ json: {
    content: [
      { tmdbId: 100, title: "First suggested film", releaseDate: "2025-01-01", posterUrl: null, overview: "" },
      { tmdbId: 101, title: "TMDB fixture", releaseDate: "2025-01-01", posterUrl: null, overview: "A film from TMDB." },
    ],
    page: 1, totalPages: 1, totalResults: 2,
  } }));
  let unavailable = false;
  await page.route("**/api/tmdb/movies/101?**", route => unavailable ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: {
    tmdbId: 101, imdbId: null, originalLanguage: "en", title: "TMDB fixture", runtime: 100,
    releaseDate: "2025-01-01", overview: "A film from TMDB.", posterUrl: null, backdropUrl: null,
    trailerUrl: null, voteAverage: 7, voteCount: 100, genres: [], cast: [], directors: [], producers: [], similarTmdbIds: [],
  } }));

  const featured = "/en/lists/discover?feed=featured";
  const preview = "/en/films/?tmdb=101";
  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto(featured);
  const filmLink = page.getByRole("link", { name: "TMDB fixture · TMDB", exact: true });
  await expect(filmLink).toHaveAttribute("href", preview);
  await filmLink.click();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "TMDB fixture", exact: true })).toBeVisible();
  await expect(page).toHaveURL(preview);
  const backToCollections = main.getByRole("link", { name: /Collections$/ });
  await expect(backToCollections).toHaveAttribute("href", featured);
  await backToCollections.click();
  await expect(page).toHaveURL(featured);
  await expect(filmLink).toBeFocused();

  const filmTitle = page.getByRole("heading", { name: "TMDB fixture", exact: true }).getByRole("link");
  await filmTitle.press("Enter");
  await expect(main.getByRole("heading", { level: 1, name: "TMDB fixture", exact: true })).toBeVisible();
  await page.goBack();
  await expect(filmTitle).toBeFocused();

  unavailable = true;
  await filmLink.click();
  const error = main.getByRole("alert");
  await expect(error.getByRole("link")).toHaveAttribute("href", featured);
  await error.getByRole("link").click();
  await expect(page).toHaveURL(featured);
  await expect(filmLink).toBeFocused();

  unavailable = false;
  await page.setViewportSize({ width: 1440, height: 900 });
  await filmLink.click();
  const header = page.locator("header").first();
  await header.getByRole("button", { name: "Account", exact: true }).click();
  await header.getByRole("link", { name: "УКР", exact: true }).click();
  await expect(page).toHaveURL("/uk/films/?tmdb=101");
  await page.route(url => url.pathname === "/uk/films" && url.searchParams.get("tmdb") === "101", route =>
    route.fulfill({ status: 308, headers: { location: "/uk/films/?tmdb=101" } }),
  );
  await page.reload();
  await expect(page).toHaveURL("/uk/films/?tmdb=101");
  const localizedBack = main.getByRole("link", { name: /Добірки$/ });
  await expect(localizedBack).toHaveAttribute("href", "/uk/lists/discover?feed=featured");
  await localizedBack.click();
  await expect(page).toHaveURL("/uk/lists/discover?feed=featured");
  await expect(filmLink).toBeFocused();

  await page.goto(preview);
  await expect(main.getByRole("link", { name: /back to film catalog/i })).toHaveAttribute("href", "/en/films");
  await main.getByRole("link", { name: "Sign in to add film", exact: true }).click();
  await expect(page).toHaveURL("/en/login");
  await expect(main.getByRole("heading", { name: "Welcome back", exact: true })).toBeVisible();
  await header.getByRole("button", { name: "Account", exact: true }).click();
  await header.getByRole("link", { name: "УКР", exact: true }).click();
  await expect(page).toHaveURL("/uk/login");
  expect(await page.evaluate(() => window.history.state?.usr?.returnTo)).toBe("/uk/films/?tmdb=101");
});

test("featured lists omits empty categories when real category data exists", async ({ page }) => {
  const featuredList = {
    id: 1,
    name: "Films to revisit",
    description: "A public film list.",
    ownerId: 2,
    ownerUsername: "FilmFan",
    ownerAvatarUrl: null,
    itemCount: 0,
    likeCount: 0,
    featuredCategory: "REWIND_COMMUNITY",
    tags: [],
    previewMovies: [],
  };
  await installCommonResponses(page, { ...emptyPage, content: [featuredList], totalPages: 1, totalElements: 1 });
  await page.goto("/en/lists/discover?feed=featured");

  const main = page.getByRole("main");
  await expect(main).toHaveAttribute("aria-busy", "false");
  const categories = main.locator('section[class*="featuredCategorySection"]');
  await expect(categories).toHaveCount(1);
  await expect(categories.locator('[class*="sectionHeading"] h2')).toHaveText("Rewind community");
  await expect(categories.locator("article h2 a")).toHaveText("Films to revisit");
  await expect(main.getByText("No featured lists have been published yet.", { exact: true })).toHaveCount(0);
});

for (const category of ["REWIND_COMMUNITY", "FILMMAKER_RECOMMENDATIONS"] as const) {
  test(`featured list retry restores focus when ${category} is returned`, async ({ page }) => {
    await installCommonResponses(page, emptyPage);
    let attempts = 0;
    await page.route("**/api/lists/public/featured**", route => {
      attempts += 1;
      if (attempts < 3) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: {
        ...emptyPage, totalPages: 1, totalElements: 1,
        content: [{ id: 21, name: "Recovered list", ownerId: 22, ownerUsername: "Editor", itemCount: 0, likeCount: 0, featuredCategory: category, tags: [], previewMovies: [] }],
      } });
    });
    await page.setViewportSize({ width: 393, height: 900 });
    await page.goto("/en/lists/discover?feed=featured");
    const retry = page.getByRole("button", { name: "Retry", exact: true });
    await expect(retry).toBeVisible();
    await retry.press("Enter");
    await expect.poll(() => attempts).toBe(2);
    await expect(retry).toBeEnabled();
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await expect(page.getByRole("link", { name: "Recovered list", exact: true }).first()).toBeVisible();
    const heading = page.locator('section[class*="featuredCategorySection"]').getByRole("heading", { name: category === "REWIND_COMMUNITY" ? /rewind community/i : /filmmaker recommendations/i });
    await expect(heading).toBeFocused();
    await expect(heading).toHaveCSS("outline-style", "solid");
    expect(attempts).toBe(3);
  });
}

test("featured empty status waits for the current view response after landing navigation", async ({ page }) => {
  await page.addInitScript(() => {
    const observedWindow = window as Window & { __featuredEmptyStatusWasShown?: boolean };
    observedWindow.__featuredEmptyStatusWasShown = false;
    new MutationObserver(records => {
      for (const node of records.flatMap(record => [...record.addedNodes])) {
        if (node.textContent?.includes("No featured lists have been published yet.")) {
          observedWindow.__featuredEmptyStatusWasShown = true;
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });

  const featuredList = {
    id: 11,
    name: "Films to revisit",
    description: "A public film list.",
    ownerId: 12,
    ownerUsername: "FilmFan",
    itemCount: 0,
    likeCount: 0,
    featuredCategory: "REWIND_COMMUNITY",
    tags: [],
    previewMovies: [],
  };
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "featured-navigation" } }));
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/users/popular-reviewers**", route => route.fulfill({ json: [] }));
  await page.route("**/api/tags/popular", route => route.fulfill({ json: [] }));
  await page.route(url => /(?:^|\/)api\/lists\/public\//.test(url.pathname), async route => {
    const url = new URL(route.request().url());
    const apiPath = url.pathname.match(/(?:^|\/)api(\/.*)$/)?.[1];
    if (apiPath === "/lists/public/featured") {
      if (url.searchParams.get("size") !== "6") await new Promise(resolve => setTimeout(resolve, 600));
      const content = [featuredList];
      return route.fulfill({ json: { content, totalPages: 1, totalElements: 1, number: 0, size: 12 } });
    }
    return route.fulfill({ json: emptyPage });
  });

  await page.goto("/en/lists/discover");
  const main = page.getByRole("main");
  const featuredLanding = main.locator('section[class*="landingSection"]').filter({ has: page.getByRole("heading", { name: "Featured lists" }) });
  await expect(featuredLanding.getByRole("link", { name: "Films to revisit" }).first()).toBeVisible();
  await featuredLanding.getByRole("link", { name: "View all" }).click();

  const featuredPage = main.locator('[class*="featuredCategorySections"]');
  await expect(featuredPage).toHaveAttribute("aria-busy", "true");
  await expect(main.getByText("No featured lists have been published yet.", { exact: true })).toHaveCount(0);
  await expect(featuredPage.locator('[class*="skeleton"]').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as Window & { __featuredEmptyStatusWasShown?: boolean }).__featuredEmptyStatusWasShown)).toBe(false);
  await expect(featuredPage.locator("article h2 a")).toHaveText("Films to revisit", { timeout: 10000 });
});

test("featured error and retry states do not announce an empty feed", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "featured-retry" } }));
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/users/popular-reviewers**", route => route.fulfill({ json: [] }));
  await page.route("**/api/tags/popular", route => route.fulfill({ json: [] }));
  await page.route("**/api/tmdb/movies/discover**", route => route.fulfill({ json: { content: [], page: 1, totalPages: 0, totalResults: 0 } }));
  await page.route(url => url.pathname.includes("/api/lists/public/featured"), route => {
    requests += 1;
    if (requests === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: emptyPage });
  });

  await page.goto("/en/lists/discover?feed=featured");
  const main = page.getByRole("main");
  const featuredPage = main.locator('[class*="featuredCategorySections"]');
  await expect(main).toHaveAttribute("aria-busy", "false");
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(main.locator('section[class*="featuredCategorySection"]')).toHaveCount(3);
  await expect(main.getByText("No featured lists have been published yet.", { exact: true })).toHaveCount(0);

  await main.getByRole("button", { name: "Retry" }).click();
  await expect.poll(() => requests).toBeGreaterThan(1);
  await expect(main).toHaveAttribute("aria-busy", "false");
  await expect(main.getByText("TMDB has no popular films to show right now.", { exact: true })).toBeVisible();
  await expect(main.locator('section[class*="featuredCategorySection"]')).toHaveCount(0);
  expect(requests).toBeGreaterThanOrEqual(2);
});

import { expect, test } from "@playwright/test";
import { appApiPath } from "./fixtures/hosted-auth";

const emptyPage = { content: [], number: 0, size: 12, totalElements: 0, totalPages: 0 };
const populated = <T>(item: T) => ({ ...emptyPage, content: [item], totalElements: 1, totalPages: 1 });
const date = "2026-10-18T12:30:00Z";
const user = { id: 27, username: "public-fixture", displayName: "Public Fixture", avatarUrl: null };
const movie = { id: 9, title: "Example Film", releaseDate: "2021-01-01", durationMinutes: 155, ageRating: "12+", photoUrl: null, backdropUrl: null, trailerUrl: null };
const list = { id: 17, name: "Published list fixture", description: null, listType: "CUSTOM", isPublic: true, isRanked: false, ownerId: user.id, ownerUsername: user.username, ownerAvatarUrl: null, tags: [], likeCount: 0, movies: [], previewMovies: [], itemCount: 0 };
const review = { id: 42, content: "Published review fixture", rating: 4, createdAt: date, author: user, movie, likes: 0, likedBy: [] };
const article = { id: 15, slug: "класика-кіно", category: "NEWS", title: "Published article fixture", excerpt: null, content: "Test publication body", coverUrl: null, publishedAt: date };
const tag = { slug: "fixture-tag", name: "Fixture Tag" };
const tmdbMovie = { tmdbId: 101, title: "TMDB fixture film", genres: [], cast: [], directors: [], producers: [] };

const scenarios = [
  { tab: "users", route: `users/${user.id}`, result: user.displayName, content: user.displayName },
  { tab: "lists", route: `lists/public/${list.id}`, result: list.name, content: list.name },
  { tab: "reviews", route: `reviews/${review.id}`, result: review.content, content: review.content },
  { tab: "journal", route: `journal/${encodeURIComponent(article.slug)}`, result: article.title, content: article.title },
  { tab: "tags", route: "lists/discover", result: tag.name, content: "There are no lists for this tag yet." },
] as const;

for (const scenario of scenarios) {
  test(`Pages returns to the same ${scenario.tab} search after reloading the result`, async ({ page, baseURL }) => {
    test.skip(!baseURL || !new URL(baseURL).pathname.startsWith("/rewind-letterboxd"), "Requires the GitHub Pages build under its deployed base path.");
    const root = new URL("/rewind-letterboxd/", baseURL);
    const detailPaths = new Map<string, unknown>([
      [`/api/users/${user.id}/profile`, { ...user, hq: false, stats: {}, ratingDistribution: [], socialLinks: [], lists: [], recentReviews: [] }],
      [`/api/lists/public/${list.id}`, list],
      [`/api/reviews/${review.id}`, review],
      [`/api/journal/articles/${article.slug}`, { ...article, language: "en" }],
    ]);
    await page.route(url => Boolean(appApiPath(url.pathname)), async route => {
      const request = route.request();
      const path = decodeURIComponent(appApiPath(new URL(request.url()).pathname));
      if (path === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
      expect(request.method()).toBe("GET");
      if (path === "/api/users/me") return route.fulfill({ status: 401, json: {} });
      if (path === "/api/site/config") return route.fulfill({ json: { defaultLocale: "en", journalEnabled: true } });
      if (path === "/api/search/global") return route.fulfill({ json: {
        films: emptyPage, users: populated(user), lists: populated(list),
        reviews: populated({ ...review, movieId: movie.id, movieTitle: movie.title, userId: user.id, username: user.username }),
        journal: populated(article), tags: [tag], people: [],
      } });
      return route.fulfill({ json: detailPaths.get(path) ?? (path.endsWith("/unread-count") ? { count: 0 } : emptyPage) });
    });

    await page.setViewportSize({ width: 393, height: 900 });
    await page.goto(new URL(`en/search/?q=fixture&tab=${scenario.tab}`, root).href);
    const main = page.getByRole("main");
    const result = main.getByRole("link", { name: new RegExp(scenario.result) }).first();
    const canonical = new URL(`en/${scenario.route}/`, root);
    await expect(result).toBeVisible();
    expect(new URL((await result.getAttribute("href"))!, root).pathname).toBe(canonical.pathname);
    await result.click();
    await expect(page).toHaveURL(url => url.pathname === canonical.pathname);
    await expect(main.getByText(scenario.content, { exact: true }).first()).toBeVisible();

    const reload = await page.reload({ waitUntil: "domcontentloaded" });
    expect(reload?.status()).toBe(200);
    expect(reload?.request().redirectedFrom()).toBeNull();
    await expect(main.getByText(scenario.content, { exact: true }).first()).toBeVisible();
    await main.locator(`a[href*="q=fixture"][href*="tab=${scenario.tab}"]:visible`).first().click();
    await expect(page).toHaveURL(url => /\/search\/?$/.test(url.pathname)
      && url.searchParams.get("q") === "fixture" && url.searchParams.get("tab") === scenario.tab);
    await expect(result).toBeVisible();
  });
}

test("Pages restores the TMDB result after reloading the canonical preview URL", async ({ page, baseURL }) => {
  test.skip(!baseURL || !new URL(baseURL).pathname.startsWith("/rewind-letterboxd"), "Requires the GitHub Pages build under its deployed base path.");
  const root = new URL("/rewind-letterboxd/", baseURL);
  await page.route(url => Boolean(appApiPath(url.pathname)), async route => {
    const request = route.request();
    const path = appApiPath(new URL(request.url()).pathname);
    if (path === "/api/auth/refresh" || path === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    expect(request.method()).toBe("GET");
    if (path === "/api/tmdb/movies/search") return route.fulfill({ json: populated(tmdbMovie) });
    if (path === `/api/tmdb/movies/${tmdbMovie.tmdbId}`) return route.fulfill({ json: tmdbMovie });
    return route.fulfill({ json: path === "/api/genres" ? [] : emptyPage });
  });

  const catalog = new URL("en/films/?q=fixture&year=2020", root);
  const preview = new URL(catalog);
  preview.searchParams.set("tmdb", String(tmdbMovie.tmdbId));
  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto(catalog.href);
  const result = page.getByRole("heading", { name: tmdbMovie.title, exact: true }).getByRole("link");
  await expect(result).toHaveAttribute("href", preview.pathname + preview.search);
  await result.press("Enter");
  await expect(page).toHaveURL(preview.href);
  await expect(page.locator("#tmdb-preview-title")).toHaveText(tmdbMovie.title);
  const reload = await page.reload({ waitUntil: "domcontentloaded" });
  expect(reload?.status()).toBe(200);
  expect(reload?.request().redirectedFrom()).toBeNull();
  await page.getByRole("link", { name: /back to film catalog/i }).press("Enter");
  await expect(page).toHaveURL(catalog.href);
  await expect(result).toBeFocused();
  await expect(result).toBeInViewport();
});

test("Pages returns to the film reviews after switching sign-in language", async ({ page, baseURL }) => {
  test.skip(!baseURL || !new URL(baseURL).pathname.startsWith("/rewind-letterboxd"), "Requires the GitHub Pages build under its deployed base path.");
  const root = new URL("/rewind-letterboxd/", baseURL);
  const destination = `/en/films/${movie.id}/?reviewView=all#reviews-title`;
  let loginRequests = 0;
  await page.route(url => Boolean(appApiPath(url.pathname)), async route => {
    const request = route.request();
    const path = appApiPath(new URL(request.url()).pathname);
    if (path === "/api/auth/login") {
      expect(request.method()).toBe("POST");
      loginRequests++;
      return route.fulfill({ status: 204 });
    }
    if (path === "/api/auth/refresh" || path === "/api/users/me") {
      if (!loginRequests) return route.fulfill({ status: 401, json: {} });
      return route.fulfill({ json: { ...user, role: "USER" } });
    }
    expect(request.method()).toBe("GET");
    if (path === "/api/auth/csrf") return route.fulfill({ json: { token: "fixture-csrf" } });
    if (path === `/api/movies/${movie.id}/details`) return route.fulfill({ json: {
      ...movie, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [],
    } });
    return route.fulfill({ json: emptyPage });
  });

  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto(new URL(`uk/films/${movie.id}/?reviewView=all#reviews-title`, root).href);
  await page.getByRole("link", { name: "Увійти, щоб оцінити чи написати огляд", exact: true }).click();
  await expect(page.getByRole("heading", { name: "З поверненням", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "English", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome back", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Forgot password?", exact: true }).click();
  await page.getByRole("button", { name: "Return", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome back", exact: true })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("fixture@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("fixture-password-only");
  await page.getByRole("button", { name: "Log in", exact: true }).click();

  await expect(page).toHaveURL(new URL(destination.slice(1), root).href);
  await expect(page.locator("#reviews-title")).toBeFocused();
  expect(loginRequests).toBe(1);
});

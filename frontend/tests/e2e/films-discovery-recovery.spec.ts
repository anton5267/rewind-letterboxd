import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { appApiPath } from "./fixtures/hosted-auth";

const filmPage = (title: string) => ({
  content: [{ id: 51001, title, releaseDate: "2024-02-29", rating: 4.7, photoUrl: null }],
  totalPages: 1,
  totalElements: 1,
  number: 0,
  size: 6,
});

const reviewPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 4 };

test.describe("Discovery touch", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("Discovery suggestion retries and links accept a single tap", async ({ page, baseURL }) => {
    let queries = 0;
    await page.route(url => appApiPath(url.pathname).startsWith("/api/"), route => {
      const url = new URL(route.request().url());
      const path = appApiPath(url.pathname);
      if (path === "/api/users/me") return route.fulfill({ status: 401, json: {} });
      if (path === "/api/genres") return route.fulfill({ json: [] });
      if (path === "/api/movies/search" && url.searchParams.has("q")) {
        return ++queries === 1 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: filmPage("Dune") });
      }
      return route.fulfill({ json: reviewPage });
    });
    await page.goto(new URL("uk/films/discover/", `${baseURL!.replace(/\/$/, "")}/`).href);
    await page.locator('button[aria-controls="discover-filters"]').tap();
    const query = page.locator("#discover-film-query");
    await query.tap();
    await query.fill("Dun");
    await page.locator("form [role=alert] button").tap();
    await expect.poll(() => queries).toBe(2);
    const option = page.getByRole("option", { name: /Dune/ });
    await expect(option).toBeInViewport();
    await option.tap();
    await expect(page).toHaveURL(/\/uk\/films\/51001\/?$/);
  });
});

test("Discovery suggestion retries restore typing and keyboard selection", async ({ page, baseURL }) => {
  let queries = 0;
  await page.route(url => appApiPath(url.pathname).startsWith("/api/"), route => {
    const url = new URL(route.request().url());
    const path = appApiPath(url.pathname);
    if (path === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (path === "/api/genres") return route.fulfill({ json: [] });
    if (path === "/api/movies/search" && url.searchParams.has("q")) {
      queries++;
      if (queries === 1) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: queries === 2 ? { content: "invalid" } : filmPage("Dune") });
    }
    return route.fulfill({ json: reviewPage });
  });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto(new URL("uk/films/discover/", `${baseURL!.replace(/\/$/, "")}/`).href);
  const query = page.locator("#discover-film-query");
  const toggle = page.locator('button[aria-controls="discover-filters"]');
  await expect(query).toBeHidden();
  await toggle.click();
  await expect(query).toBeInViewport();
  await query.click();
  await query.fill("Dun");
  const retry = page.locator("form [role=alert] button");
  await expect(retry).toBeVisible();
  await retry.press("Enter");
  await expect(query).toBeFocused();
  await expect.poll(() => queries).toBe(2);
  await retry.click();
  await expect(query).toBeFocused();
  await expect(query).toHaveValue("Dun");
  await expect(page.getByRole("listbox")).toContainText("Dune");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: /Dune/ })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(query).toBeFocused();
  await toggle.click();
  await expect(query).toBeHidden();
  await page.setViewportSize({ width: 320, height: 568 });
  await toggle.click();
  await expect(query).toHaveValue("Dun");
  await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 320);
  expect(queries).toBe(3);
});

test("Discovery suggestions follow all filters even when the query stays the same", async ({ page, baseURL }) => {
  await page.route(url => Boolean(appApiPath(url.pathname)), route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/genres")) return route.fulfill({ json: [{ id: 2, name: "Drama" }] });
    if (url.pathname.endsWith("/api/movies/search")) {
      const label = ["q", "year", "minRating", "genreId"].map(key => url.searchParams.get(key) || "any").join("-");
      return route.fulfill({ json: filmPage(label) });
    }
    return route.fulfill({ json: reviewPage });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(new URL("en/films/discover/", `${baseURL!.replace(/\/$/, "")}/`).href);
  const filters = page.locator("main header select");
  const query = page.locator("#discover-film-query");
  await filters.nth(0).selectOption("2024");
  await query.fill("Dune");
  const suggestions = page.getByRole("listbox");
  await expect(suggestions).toContainText("Dune-2024-any-any");
  await filters.nth(1).selectOption("4");
  await filters.nth(2).selectOption("2");
  await query.focus();
  await expect(suggestions).toContainText("Dune-2024-4-2");
  await filters.nth(0).selectOption("");
  await query.focus();
  await expect(suggestions).toContainText("Dune-any-4-2");
});

test("Global search returns focus to each mobile shortcut after Back", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.route(url => Boolean(appApiPath(url.pathname)), route => route.fulfill({ status: 503, json: {} }));
  await page.goto(new URL("uk/search/", `${baseURL!.replace(/\/$/, "")}/`).href);
  const links = page.locator("main nav[class*='shortcuts'] a");
  await expect(links).toHaveCount(6);
  for (const link of await links.all()) {
    const target = new URL((await link.getAttribute("href"))!, page.url());
    await link.click();
    await page.waitForURL(target.href);
    await expect(links).toHaveCount(0);
    await page.goBack();
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport();
  }
});

test("Discovery restores the filtered rail, search text and exact poster on return", async ({ page, baseURL }) => {
  const movies = Array.from({ length: 6 }, (_, index) => ({
    ...filmPage(`Discovery ${index + 1}`).content[0], id: 51001 + index,
  }));
  await page.route(url => Boolean(appApiPath(url.pathname)), route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/movies/search")) return route.fulfill({ json: {
      ...filmPage(""), content: movies, totalElements: movies.length,
    } });
    if (url.pathname.endsWith("/api/genres")) return route.fulfill({ json: [{ id: 2, name: "Drama" }] });
    const movie = movies.find(item => url.pathname.endsWith(`/api/movies/${item.id}/details`));
    if (movie) return route.fulfill({ json: {
      ...movie, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [],
    } });
    if (url.pathname.includes("/reviews") || url.pathname.includes("/lists/")) return route.fulfill({ json: reviewPage });
    return route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(new URL("en/films/discover/", `${baseURL!.replace(/\/$/, "")}/`).href);
  const filters = page.locator("main header select");
  await filters.nth(0).selectOption("2024");
  await filters.nth(1).selectOption("4");
  await filters.nth(2).selectOption("2");
  const search = page.locator("#discover-film-query");
  await search.fill("Discovery");
  await search.press("Escape");
  await page.setViewportSize({ width: 393, height: 852 });
  const poster = page.getByRole("link", { name: "6. Discovery 6", exact: true });
  for (const back of ["history", "toolbar"]) {
    await poster.press("Enter");
    await expect(page.getByRole("heading", { name: "Discovery 6", level: 1 })).toBeVisible();
    if (back === "history") await page.goBack();
    else await page.getByRole("main").getByRole("link", { name: "Films", exact: true }).first().click();
    await expect(poster).toBeFocused();
    await expect(poster).toBeInViewport({ ratio: 0.95 });
    await expect(search).toHaveValue("Discovery");
    for (const [index, value] of ["2024", "4", "2"].entries()) await expect(filters.nth(index)).toHaveValue(value);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const allFilms = page.locator('[data-films-feed="popular"] h2 + a');
  const url = new URL((await allFilms.getAttribute("href"))!, page.url());
  expect(Object.fromEntries(url.searchParams)).toEqual({ sort: "rating_desc", year: "2024", minRating: "4", genreId: "2" });
  await search.focus();
  await expect(page.getByRole("listbox")).toBeVisible();
  await search.press("Escape");
  await search.press("ArrowDown");
  await expect(search).toHaveAttribute("aria-expanded", "true");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/films\/51001\/?$/);
  await expect(page.getByRole("heading", { name: "Discovery 1", level: 1 })).toBeVisible();
  await page.goBack();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("Discovery");
});

test("Discovery retries keep the active control during a slow response and isolate incomplete feeds", async ({ page }) => {
  const attempts = new Map<string, number>();
  const endpoints = ["/api/movies/search", "/api/reviews/recent", "/api/reviews/popular", "/api/lists/public/team"];
  let release = () => {};
  const slow = new Promise<void>(resolve => { release = resolve; });
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (!endpoints.includes(path)) return route.fulfill({ json: [] });
    const attempt = (attempts.get(path) ?? 0) + 1;
    attempts.set(path, attempt);
    if (attempt === 1) return route.fulfill({ json: { totalElements: 2 } });
    if (path === endpoints[0]) await slow;
    return route.fulfill({ json: path === endpoints[0] ? filmPage("Dune") : reviewPage });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/en/films/discover");
  const retry = (key: string) => page.locator(`[data-films-feed="${key}"] [data-retry-button]`);
  try {
    await expect(page.locator("[data-films-feed] [data-retry-button]")).toHaveCount(4);
    await retry("popular").press("Enter");
    await expect.poll(() => attempts.get(endpoints[0])).toBe(2);
    await expect(retry("popular")).toHaveAttribute("aria-busy", "true");
    await expect(retry("popular")).toBeFocused();
    await page.keyboard.press("Enter");
    await retry("recent").focus();
  } finally { release(); }
  await expect(page.getByRole("link", { name: "1. Dune" })).toBeVisible();
  await expect(retry("recent")).toBeFocused();
  for (const key of ["recent", "reviews", "crew"]) {
    await retry(key).press("Enter");
    await expect(page.locator(`[data-films-feed="${key}"] h2`)).toBeFocused();
  }
  expect(endpoints.map(path => attempts.get(path))).toEqual([2, 2, 2, 2]);
});

test("Films Discovery recovers API failures, applies filters and keeps retry keyboard focus", async ({ page }, testInfo) => {
  let filmRequests = 0;
  let genreRequests = 0;
  let crewRequests = 0;

  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "films-discovery-recovery" } }));
  await page.route("**/api/*/unread-count", route => route.fulfill({ json: { count: 0 } }));
  await page.route("**/api/movies/search**", route => {
    filmRequests += 1;
    return filmRequests < 3
      ? route.fulfill({ status: 503, json: { message: "Temporary failure" } })
      : route.fulfill({ json: filmPage("Dune") });
  });
  await page.route("**/api/genres", route => {
    genreRequests += 1;
    return genreRequests === 1
      ? route.fulfill({ status: 503, json: { message: "Temporary failure" } })
      : route.fulfill({ json: [{ id: 2, name: "Science Fiction" }] });
  });
  await page.route("**/api/reviews/recent**", route => route.fulfill({ json: reviewPage }));
  await page.route("**/api/reviews/popular**", route => route.fulfill({ json: reviewPage }));
  await page.route("**/api/lists/public/team**", route => {
    crewRequests += 1;
    return crewRequests === 1
      ? route.fulfill({ status: 503, json: { message: "Temporary failure" } })
      : route.fulfill({
          json: {
            content: [{
              id: 88501,
              name: "Recovered crew choice",
              description: "Team-curated films",
              ownerId: 88502,
              ownerUsername: "rewind",
              tags: [],
              likeCount: 2,
              itemCount: 3,
              previewMovies: [{
                id: 88503,
                title: "Recovered crew film",
                releaseDate: "2024-01-01",
                rating: 7.5,
                photoUrl: null,
              }],
            }],
            totalPages: 1,
            totalElements: 1,
            number: 0,
            size: 6,
          },
        });
  });

  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/uk/films/discover");

  const popular = page.getByRole("region", { name: "Популярні фільми" });
  const retry = popular.getByRole("button", { name: "Спробувати ще" });
  await expect(retry).toBeVisible();
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => filmRequests).toBe(2);
  await expect(popular).toHaveAttribute("aria-busy", "false");
  const repeatedRetry = popular.getByRole("button", { name: "Спробувати ще" });
  await expect(repeatedRetry).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(popular.getByRole("link", { name: "1. Dune" })).toBeVisible();
  await expect(popular.locator("[class*=fallback]")).toHaveText("Dune");
  await expect(page.locator("#popular-films-title")).toBeFocused();

  const captureDirectory = resolve(process.cwd(), "../artifacts/visual-audit-20261104/films-discovery-fallback");
  await mkdir(captureDirectory, { recursive: true });
  const platform = testInfo.project.name.includes("iOS") ? "ios-webkit" : testInfo.project.name.includes("Android") ? "android-chromium" : "desktop-chromium";
  await page.setViewportSize({ width: 393, height: 852 });
  await page.screenshot({ path: resolve(captureDirectory, `${platform}-uk-phone-393.png`), fullPage: true });

  await page.setViewportSize({ width: 1440, height: 1000 });
  const crew = page.getByRole("region", { name: "Добірки команди" });
  const crewRetry = crew.getByRole("button", { name: "Спробувати ще" });
  await expect(crewRetry).toBeVisible();
  await crewRetry.click();
  await expect(crew).toHaveAttribute("aria-busy", "false");
  await expect(crew.getByRole("link", { name: "Recovered crew film" })).toBeVisible();
  const genreRetry = page.getByRole("button", { name: "Спробувати ще" });
  await expect(genreRetry).toBeVisible();
  const genreNoticeBox = await page.locator("[class*=genreRetry]").boundingBox();
  const desktopFiltersBox = await page.locator("[class*=filterControls]").boundingBox();
  const firstSectionHeadingBox = await page.locator("#popular-films-title").boundingBox();
  expect(genreNoticeBox).not.toBeNull();
  expect(desktopFiltersBox).not.toBeNull();
  expect(firstSectionHeadingBox).not.toBeNull();
  expect(genreNoticeBox!.y).toBeGreaterThanOrEqual(desktopFiltersBox!.y + desktopFiltersBox!.height);
  expect(genreNoticeBox!.y + genreNoticeBox!.height).toBeLessThanOrEqual(firstSectionHeadingBox!.y);
  await genreRetry.click();
  const genre = page.getByRole("combobox", { name: "Жанр" });
  await expect(genre).toBeEnabled();
  await expect(genre.locator("option")).toHaveText(["Жанр", "Наукова фантастика"]);

  await page.getByLabel("Рік").selectOption("2024");
  await page.getByLabel("Рейтинг").selectOption("4");
  await genre.selectOption("2");
  await page.getByLabel("Пошук фільмів").fill("Dune");
  const filteredRequest = page.waitForRequest(request => {
    if (!request.url().includes("/api/movies/search")) return false;
    const query = new URL(request.url()).searchParams;
    return query.get("q") === "Dune" && query.get("year") === "2024" && query.get("minRating") === "4" && query.get("genreId") === "2";
  });
  await page.getByRole("button", { name: "Пошук", exact: true }).click();
  await filteredRequest;

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  await expect(page.locator('main article a[href="/uk/films/51001"]').first()).toBeVisible();
  await page.screenshot({ path: resolve(captureDirectory, `${platform}-uk-desktop-1440.png`), fullPage: true });
});

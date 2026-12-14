import { expect, test } from "@playwright/test";

const emptyMoviePage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 };
const emptyGlobalResults = {
  films: emptyMoviePage,
  users: { content: [], totalElements: 0 },
  lists: { content: [], totalElements: 0 },
  tags: [],
  people: [],
  reviews: { content: [], totalElements: 0 },
  journal: { content: [], totalElements: 0 },
};
const catalogMovie = { id: 980_101, title: "A Film to Browse", photoUrl: null, releaseDate: "2024-01-01", rating: 7.5 };
const tmdbSearchPage = {
  content: [{ tmdbId: 872585, title: "The Godfather", releaseDate: "1972-03-24", posterUrl: null, overview: "A crime drama." }],
  page: 1,
  totalPages: 1,
  totalResults: 1,
};

async function mockFilmCatalog(page: import("@playwright/test").Page) {
  await page.route("**/api/genres", route => route.fulfill({ json: [{ id: 18, name: "Drama" }] }));
  await page.route("**/api/tmdb/movies/discover**", route => route.fulfill({ json: {
    content: [], totalElements: 0, totalPages: 0, number: 0, size: 8,
  } }));
  await page.route("**/api/movies/search**", route => {
    const requestUrl = new URL(route.request().url());
    const number = Number(requestUrl.searchParams.get("page") ?? 0);
    return route.fulfill({ json: {
      content: [catalogMovie], totalElements: 2, totalPages: 2, number,
      size: Number(requestUrl.searchParams.get("size") ?? 12),
    } });
  });
}

test("an empty global Films search continues to TMDB without importing a movie", async ({ page }) => {
  let importRequests = 0;
  await page.route("**/api/search/global?**", route => route.fulfill({ json: emptyGlobalResults }));
  await page.route("**/api/genres", route => route.fulfill({ json: [] }));
  await page.route("**/api/movies/search**", route => route.fulfill({ json: emptyMoviePage }));
  await page.route("**/api/tmdb/movies/search**", route => route.fulfill({ json: tmdbSearchPage }));
  await page.route("**/api/tmdb/movies/discover**", route => route.fulfill({ json: {
    content: [], totalPages: 0, totalResults: 0, page: 1,
  } }));
  page.on("request", request => {
    if (request.method() === "POST" && request.url().includes("/api/tmdb/movies/import")) importRequests += 1;
  });

  await page.goto("/en/search?q=The%20Godfather&tab=films");

  await expect(page).toHaveURL("/en/films?q=The%20Godfather");
  await expect(page.getByRole("heading", { name: "TMDB results for “The Godfather”" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "The Godfather" })).toBeVisible();
  await expect(page.getByRole("link", { name: "The Godfather · TMDB", exact: true })).toHaveAttribute("href", "/en/films?q=The+Godfather&tmdb=872585");
  expect(importRequests).toBe(0);
});

test("a local Films match stays in global search", async ({ page }) => {
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults,
    films: { content: [{ id: 42, title: "Dune", releaseDate: "2021-10-22", rating: 8, photoUrl: null }], number: 0, totalElements: 1, totalPages: 1, size: 6 },
  } }));

  await page.goto("/uk/search?q=Dune&tab=films");

  await expect(page).toHaveURL("/uk/search?q=Dune&tab=films");
  await expect(page.getByRole("link", { name: "Dune Постер", exact: true })).toBeVisible();
});

test("keyboard users can cross an empty Films tab without leaving global search", async ({ page }) => {
  await mockFilmCatalog(page);
  await page.route("**/api/tmdb/movies/search**", route => route.fulfill({ json: tmdbSearchPage }));
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults,
    users: { content: [{ id: 42, username: "filmfan", displayName: "Film Fan", avatarUrl: null, followerCount: 0, followingCount: 0 }], totalElements: 1 },
  } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/search?q=Godfather");
  const all = page.getByRole("tab", { name: "All", exact: true });
  const films = page.getByRole("tab", { name: "Films", exact: true });
  const users = page.getByRole("tab", { name: "Users", exact: true });
  await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-busy", "false");
  await all.focus();
  await page.keyboard.press("ArrowRight");
  await expect(films).toBeFocused();
  await expect(all).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL("/en/search?q=Godfather");
  await page.keyboard.press("ArrowRight");
  await expect(users).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("tabpanel", { name: "Users", exact: true }).getByText("Film Fan", { exact: true })).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(films).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("tabpanel", { name: "Users", exact: true })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(users).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(films).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/en/films?q=Godfather");
  await expect(page.getByRole("heading", { name: "TMDB results for “Godfather”" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("tabpanel", { name: "Users", exact: true }).getByText("Film Fan", { exact: true })).toBeVisible();
});

test("TMDB search retries the requested page and returns to it from the film preview", async ({ page }) => {
  await mockFilmCatalog(page);
  const secondMovie = { ...tmdbSearchPage.content[0], tmdbId: 240, title: "The Godfather Part II" };
  const requests: number[] = [];
  let releasePageTwo!: () => void;
  const pageTwo = new Promise<void>(resolve => { releasePageTwo = resolve; });
  await page.route("**/api/tmdb/movies/search**", async route => {
    const number = Number(new URL(route.request().url()).searchParams.get("page"));
    requests.push(number);
    if (number === 2 && requests.filter(value => value === 2).length === 1) {
      await pageTwo;
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({ json: { ...tmdbSearchPage, content: number === 2 ? [secondMovie] : tmdbSearchPage.content, page: number, totalPages: 2 } });
  });
  await page.route("**/api/tmdb/movies/240?**", route => route.fulfill({ json: { ...secondMovie, genres: [], cast: [], directors: [], producers: [] } }));

  await page.goto("/en/films?q=The+Godfather&year=1974");
  const results = page.getByRole("region", { name: "TMDB results for “The Godfather”" });
  const next = results.getByRole("button", { name: "Next", exact: true });
  await next.press("Enter");
  try {
    await expect.poll(() => requests).toEqual([1, 2]);
    await expect(next).toBeFocused();
    await expect(next).toBeDisabled();
    await next.press("Enter");
  } finally {
    releasePageTwo();
  }
  await results.getByRole("button", { name: "Retry", exact: true }).press("Enter");
  const preview = results.getByRole("link", { name: "The Godfather Part II · TMDB", exact: true });
  await expect(preview).toBeVisible();
  await expect(results.getByRole("heading", { name: "TMDB results for “The Godfather”", exact: true })).toBeFocused();
  expect(requests).toEqual([1, 2, 2]);
  const secondPage = "/en/films?q=The+Godfather&year=1974&tmdbSearchPage=2";
  await expect(page).toHaveURL(secondPage);
  await preview.click();
  await expect(page.getByRole("heading", { level: 1, name: secondMovie.title })).toBeVisible();
  await page.getByRole("link", { name: /back to film catalog/i }).click();
  await expect(page).toHaveURL(secondPage);
  await expect(preview).toBeVisible();
});

for (const width of [393, 1440]) {
  test(`REWIND and TMDB discovery preserve each other's filters and drafts at ${width}px`, async ({ page }) => {
    let catalogReads = 0;
    let discoveryReads = 0;
    await page.route("**/api/genres", route => route.fulfill({ json: [{ id: 1, tmdbId: 18, name: "Drama" }] }));
    await page.route("**/api/movies/search**", route => {
      catalogReads++;
      return route.fulfill({ json: { ...emptyMoviePage, content: [catalogMovie], totalPages: 1, totalElements: 1 } });
    });
    await page.route("**/api/tmdb/movies/discover**", route => {
      discoveryReads++;
      return route.fulfill({ json: { ...tmdbSearchPage, totalPages: 2 } });
    });

    await page.setViewportSize({ width, height: 900 });
    await page.goto("/en/films?tmdbGenreId=18&tmdbYear=1974&tmdbMinRating=7&tmdbPage=2");
    const discovery = page.locator("#tmdb-discovery-panel");
    await expect(discovery.getByRole("heading", { name: "The Godfather" })).toBeVisible();
    if (width === 393) await page.locator('button[aria-controls="film-filter-controls"]').click();
    await page.locator("#tmdb-discover-year").fill("197");
    await page.locator("#film-search-genre").selectOption("1");
    if (width === 393) await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page).toHaveURL(url => url.searchParams.get("genreId") === "1"
      && url.searchParams.get("tmdbGenreId") === "18" && url.searchParams.get("tmdbYear") === "1974"
      && url.searchParams.get("tmdbMinRating") === "7" && url.searchParams.get("tmdbPage") === "2");
    await expect(page.locator("#tmdb-discover-year")).toHaveValue("197");
    await expect.poll(() => catalogReads).toBe(2);
    expect(discoveryReads).toBe(1);

    const query = page.locator("#film-search-query");
    if (width === 393) await query.fill("Unsubmitted title");
    await page.locator("#tmdb-discover-rating").selectOption("8");
    await expect(page).toHaveURL(url => url.searchParams.get("genreId") === "1"
      && url.searchParams.get("tmdbMinRating") === "8" && !url.searchParams.has("tmdbPage")
      && !url.searchParams.has("q"));
    await expect.poll(() => discoveryReads).toBe(2);
    if (width === 393) await expect(query).toHaveValue("Unsubmitted title");
    await expect(page.locator("#tmdb-discover-year")).toHaveValue("197");
    expect(catalogReads).toBe(2);
  });
}

test("TMDB title pagination resets only when the title or year actually changes", async ({ page }) => {
  await mockFilmCatalog(page);
  await page.route("**/api/movies/search**", route => route.fulfill({ json: emptyMoviePage }));
  const tmdbReads: { page: string | null; year: string | null }[] = [];
  await page.route("**/api/tmdb/movies/search**", route => {
    const params = new URL(route.request().url()).searchParams;
    tmdbReads.push({ page: params.get("page"), year: params.get("year") });
    return route.fulfill({ json: { ...tmdbSearchPage, totalPages: 2 } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/films?q=Godfather&tmdbSearchPage=2&tmdbYear=1972&tmdbPage=2");
  await expect(page.getByRole("heading", { name: "The Godfather" })).toBeVisible();
  await page.locator("#film-search-genre").selectOption("18");
  await expect(page).toHaveURL(url => url.searchParams.get("genreId") === "18" && url.searchParams.get("tmdbSearchPage") === "2");
  expect(tmdbReads).toEqual([{ page: "2", year: null }]);

  await page.locator("#film-search-year").fill("1974");
  await expect(page).toHaveURL(url => url.searchParams.get("year") === "1974"
    && !url.searchParams.has("tmdbSearchPage") && url.searchParams.get("tmdbYear") === "1972"
    && url.searchParams.get("tmdbPage") === "2");
  await expect.poll(() => tmdbReads).toEqual([{ page: "2", year: null }, { page: "1", year: "1974" }]);
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(page.locator("#tmdb-discovery-panel")).toBeVisible();
  await expect(page.locator("#tmdb-discover-year")).toHaveValue("1972");
});

test("a delayed TMDB page cannot overwrite results for a newer title", async ({ page }) => {
  await mockFilmCatalog(page);
  let releasePage!: () => void;
  const gate = new Promise<void>(resolve => { releasePage = resolve; });
  await page.route("**/api/tmdb/movies/search**", async route => {
    const params = new URL(route.request().url()).searchParams;
    const number = Number(params.get("page"));
    if (number === 2) await gate;
    const title = params.get("q") === "Arrival" ? "Arrival" : number === 2 ? "Stale Godfather result" : "The Godfather";
    return route.fulfill({ json: { ...tmdbSearchPage, content: [{ ...tmdbSearchPage.content[0], title }], page: number, totalPages: 2 } });
  });
  try {
    await page.goto("/en/films?q=The+Godfather");
    const results = page.getByRole("region", { name: "TMDB results for “The Godfather”" });
    const nextPage = page.waitForRequest(request => new URL(request.url()).pathname.endsWith("/tmdb/movies/search") && new URL(request.url()).searchParams.get("page") === "2");
    await results.getByRole("button", { name: "Next", exact: true }).click();
    const oldRequest = await nextPage;
    const query = page.getByRole("textbox", { name: "Search films", exact: true });
    await query.fill("Arrival");
    await query.press("Enter");
    const updatedResults = page.getByRole("region", { name: "TMDB results for “Arrival”" });
    const currentResult = updatedResults.getByRole("heading", { name: "Arrival", exact: true });
    await expect(currentResult).toBeVisible();
    releasePage();
    const response = await oldRequest.response();
    if (response) await response.finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(currentResult).toBeVisible();
    await expect(updatedResults.getByText("Stale Godfather result", { exact: true })).toHaveCount(0);
    await expect(results).toHaveCount(0);
  } finally {
    releasePage();
  }
});

test("a non-film category with results stays in global search", async ({ page }) => {
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults,
    users: { content: [{ id: 42, username: "filmfan", displayName: "Film Fan", avatarUrl: null, followerCount: 0, followingCount: 0 }], totalElements: 1 },
  } }));

  await page.goto("/en/search?q=filmfan&tab=users");

  await expect(page).toHaveURL("/en/search?q=filmfan&tab=users");
  await expect(page.getByRole("link", { name: "Film Fan" })).toBeVisible();
});

test("a short empty Films search stays in global search", async ({ page }) => {
  await page.route("**/api/search/global?**", route => route.fulfill({ json: emptyGlobalResults }));

  await page.goto("/uk/search?q=x&tab=films");

  await expect(page).toHaveURL("/uk/search?q=x&tab=films");
  await expect(page.getByRole("heading", { name: "За вашим запитом нічого не знайдено" })).toBeVisible();
});

test("a failed Films search stays in global search", async ({ page }) => {
  await page.route("**/api/search/global?**", route => route.fulfill({ status: 503, json: {} }));

  await page.goto("/en/search?q=unavailable-film&tab=films");

  await expect(page).toHaveURL("/en/search?q=unavailable-film&tab=films");
  await expect(page.getByRole("tabpanel", { name: "Films", exact: true }).getByRole("alert")).toContainText("Could not complete the search.");
});

test("immediate tab selection uses the just-submitted query", async ({ page }) => {
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults,
    films: { content: [{ id: 42, title: "Dune", releaseDate: "2021-10-22", rating: 4, photoUrl: null }], number: 0, totalElements: 1, totalPages: 1, size: 6 },
  } }));
  await page.goto("/uk/search?q=Old");
  const search = page.locator("#global-search-query");
  await search.fill("Dune");
  await search.evaluate(element => {
    (element as HTMLInputElement).form!.requestSubmit();
    document.getElementById("global-search-tab-films")!.click();
  });
  await expect(page).toHaveURL("/uk/search?q=Dune&tab=films");
  await expect(search).toHaveValue("Dune");
});

test("a stale empty Films response cannot redirect a newer search", async ({ page }) => {
  let releaseOldResponse = () => {};
  let signalOldRequest = () => {};
  const oldResponseReady = new Promise<void>(resolve => { releaseOldResponse = resolve; });
  const oldRequestSeen = new Promise<void>(resolve => { signalOldRequest = resolve; });
  await page.route("**/api/search/global?**", async route => {
    const requestQuery = new URL(route.request().url()).searchParams.get("q");
    if (requestQuery === "Old film") {
      signalOldRequest();
      await oldResponseReady;
      return route.fulfill({ json: emptyGlobalResults });
    }
    return route.fulfill({ json: {
      ...emptyGlobalResults,
      films: { content: [{ id: 42, title: "Dune", releaseDate: "2021-10-22", rating: 8, photoUrl: null }], number: 0, totalElements: 1, totalPages: 1, size: 6 },
    } });
  });

  try {
    await page.goto("/uk/search?q=Old%20film&tab=films");
    await oldRequestSeen;
    await page.locator("#global-search-query").fill("Dune");
    await page.locator("#global-search-query").press("Enter");
    await expect(page).toHaveURL("/uk/search?q=Dune");
    await page.locator("#global-search-tab-films").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("link", { name: "Dune Постер", exact: true })).toBeVisible();

    releaseOldResponse();
    await expect(page).toHaveURL("/uk/search?q=Dune&tab=films");
    await expect(page.getByRole("link", { name: "Dune Постер", exact: true })).toBeVisible();
  } finally {
    releaseOldResponse();
  }
});

test("category picker keeps the explicit TMDB catalog action", async ({ page }) => {
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults,
    films: { content: [{ id: 42, title: "Dune", releaseDate: "2021-10-22", rating: 8, photoUrl: null }], number: 0, totalElements: 1, totalPages: 1, size: 6 },
  } }));

  await page.goto("/en/search?q=dune&tab=films");
  const trigger = page.locator("main [class*=categoryPicker] button");
  await expect(trigger).toHaveAccessibleName("Show results for");
  await expect(trigger).toBeVisible();
  await trigger.click();
  const listbox = page.getByRole("listbox", { name: "Show results for", exact: true });
  await expect(listbox).toBeVisible();
  await listbox.getByRole("option", { name: "Search all TMDB films", exact: true }).click();
  await expect(page).toHaveURL("/en/films?q=dune");
});

test("category picker opens as a stable overlay and closes with Escape", async ({ page }) => {
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults,
    films: { content: [{ id: 42, title: "Dune", releaseDate: "2021-10-22", rating: 8, photoUrl: null }], number: 0, totalElements: 1, totalPages: 1, size: 6 },
  } }));

  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/uk/search?q=dune&tab=films");
  const trigger = page.locator("main [class*=categoryPicker] button");
  await expect(trigger).toHaveAccessibleName("Показати результати");
  expect((await trigger.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const results = page.locator("#global-search-results");
  const resultsBefore = await results.boundingBox();
  await trigger.click();

  const listbox = page.getByRole("listbox", { name: "Показати результати", exact: true });
  await expect(listbox).toBeVisible();
  await expect(listbox.getByRole("option")).toHaveCount(9);
  const bounds = await listbox.boundingBox();
  expect(bounds?.width).toBeGreaterThanOrEqual(160);
  expect(bounds?.height).toBeLessThanOrEqual(250);
  expect(await listbox.evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgb(40, 40, 40)");
  expect(await listbox.evaluate(element => getComputedStyle(element).borderRadius)).toBe("20px");
  expect(await results.boundingBox()).toEqual(resultsBefore);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

  await page.keyboard.press("Escape");
  await expect(listbox).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await expect(listbox).toBeVisible();
  await page.locator("#global-search-query").click();
  await expect(listbox).toBeHidden();
  await expect(page).toHaveURL("/uk/search?q=dune&tab=films");
});

test("global search keeps loading and empty category content inside the selected keyboard panel", async ({ page }) => {
  let releaseResponse = () => {};
  const responseReady = new Promise<void>(resolve => { releaseResponse = resolve; });
  await page.route("**/api/search/global?**", async route => {
    await responseReady;
    await route.fulfill({ json: emptyGlobalResults });
  });

  try {
    await page.goto("/uk/search?q=empty-category&tab=lists");
    const selectedTab = page.getByRole("tab", { name: "Списки", exact: true });
    const panel = page.getByRole("tabpanel", { name: "Списки", exact: true });
    await expect(selectedTab).toHaveAttribute("aria-controls", "global-search-results");
    await expect(panel).toHaveAttribute("aria-busy", "true");
    await expect(panel.getByRole("status")).toHaveText("Пошук у Rewind...");

    releaseResponse();
    await expect(panel).toHaveAttribute("aria-busy", "false");
    await expect(panel.getByRole("heading", { name: "За вашим запитом нічого не знайдено" })).toBeVisible();
    await selectedTab.focus();
    await page.keyboard.press("Tab");
    await expect(panel).toBeFocused();
    const outline = await panel.evaluate(element => getComputedStyle(element).outlineStyle);
    expect(outline).toBe("solid");
  } finally {
    releaseResponse();
  }
});

test("global search error and retry remain in the category panel", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/search/global?**", route => {
    attempts += 1;
    return attempts === 1
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: emptyGlobalResults });
  });

  await page.goto("/en/search?q=unavailable-category&tab=journal");
  const panel = page.getByRole("tabpanel", { name: "Journal", exact: true });
  await expect(panel.getByRole("alert")).toContainText("Could not complete the search.");
  await panel.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(panel.getByRole("heading", { name: "There were no matches for your search term" })).toBeVisible();
  expect(attempts).toBe(2);
});

test("global search keeps retry focus after a repeated error and returns to the panel on recovery", async ({ page }) => {
  let attempts = 0;
  let releaseRetry = () => {};
  const retryResponseReady = new Promise<void>(resolve => { releaseRetry = resolve; });
  await page.route("**/api/search/global?**", async route => {
    attempts += 1;
    if (attempts === 2) await retryResponseReady;
    return attempts < 3
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: emptyGlobalResults });
  });

  try {
    await page.goto("/en/search?q=retry-focus&tab=journal");
    const panel = page.getByRole("tabpanel", { name: "Journal", exact: true });
    const retry = panel.getByRole("button", { name: "Retry", exact: true });
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(panel).toHaveAttribute("aria-busy", "true");
    await expect(panel.getByRole("alert")).toHaveCount(0);
    releaseRetry();
    const retryAfterFailure = panel.getByRole("button", { name: "Retry", exact: true });
    await expect(retryAfterFailure).toBeFocused();
    await retryAfterFailure.press("Enter");
    await expect(panel).toBeFocused();
    await expect(panel.getByRole("heading", { name: "There were no matches for your search term" })).toBeVisible();
    expect(attempts).toBe(3);
  } finally {
    releaseRetry();
  }
});

test("global search keeps Retry focused while loading and preserves a manual focus move", async ({ page }) => {
  let attempts = 0;
  let releaseRetry!: () => void;
  const retryResponseReady = new Promise<void>(resolve => { releaseRetry = resolve; });
  await page.route("**/api/search/global?**", async route => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: {} });
    await retryResponseReady;
    return route.fulfill({ json: emptyGlobalResults });
  });
  await page.goto("/uk/search?q=delayed-retry&tab=journal");
  const panel = page.getByRole("tabpanel", { name: "Журнал", exact: true });
  const retry = panel.getByRole("button", { name: "Спробувати ще" });
  await expect(retry).toBeVisible();
  const manualTarget = page.getByRole("link", { name: "Джерела", exact: true });
  try {
    await retry.press("Enter");
    await expect.poll(() => attempts).toBe(2);
    await expect(retry).toBeFocused();
    await expect(retry).toBeDisabled();
    await retry.press("Enter");
    expect(attempts).toBe(2);
    await page.keyboard.press("Tab");
    await expect(retry).not.toBeFocused();
    await manualTarget.focus();
    await expect(manualTarget).toBeFocused();
  } finally {
    releaseRetry();
  }
  await expect(panel.getByRole("heading", { name: "За вашим запитом нічого не знайдено" })).toBeVisible();
  await expect(manualTarget).toBeFocused();
  await expect(panel).not.toBeFocused();
});

test("empty film search shows zero results without an impossible page counter", async ({ page }) => {
  const matchingMovie = { id: 980_001, title: "A Film to Browse", photoUrl: null, releaseDate: "2024-01-01", rating: 7.5 };
  await page.route("**/api/movies/search?**", route => {
    const query = new URL(route.request().url()).searchParams.get("q");
    return route.fulfill({ json: query
      ? emptyMoviePage
      : { content: [matchingMovie], totalElements: 1, totalPages: 1, number: 0, size: 12 } });
  });
  await page.goto("/uk/films?q=empty-result");
  await expect(page.getByText("У REWIND збігів немає.", { exact: true })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Знайдено фільмів: 0" })).toBeVisible();
  await expect(page.getByText("1 / 0", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Сторінки фільмів" })).toHaveCount(0);
  const clearSearch = page.getByRole("button", { name: "Очистити пошук", exact: true });
  await expect(clearSearch).toBeVisible();
  await clearSearch.click();
  await expect(page).toHaveURL("/uk/films");
  await expect(page.getByRole("heading", { level: 2, name: matchingMovie.title })).toBeVisible();
  await expect(page.getByRole("button", { name: "Очистити пошук", exact: true })).toHaveCount(0);
});

for (const width of [393, 1440]) {
  test(`film query submit respects the separate year field at ${width}px`, async ({ page }) => {
    await mockFilmCatalog(page);
    await page.setViewportSize({ width, height: 900 });
    const initialResponse = page.waitForResponse(response => new URL(response.url()).pathname === "/api/movies/search");
    await page.goto(width <= 560 ? "/uk/films" : "/uk/films?q=cross-form-year-check");
    expect((await initialResponse).ok()).toBe(true);
    if (width <= 560) await page.getByRole("button", { name: "Фільтри", exact: true }).click();

    const query = page.locator("#film-search-query");
    const year = page.locator("#film-search-year");
    if (width <= 560) await query.fill("cross-form-year-check");
    else await expect(query).toBeHidden();
    await year.fill("2200");
    await year.evaluate(element => {
      element.addEventListener("invalid", () => { element.setAttribute("data-invalid-reported", "true"); });
    });
    const querySubmit = page.locator("form").filter({ has: query }).getByRole("button", { name: "Пошук", exact: true });
    if (width <= 560) await querySubmit.click();
    else await year.press("Enter");
    await expect(year).toHaveAttribute("data-invalid-reported", "true");
    expect(new URL(page.url()).searchParams.has("year")).toBe(false);
    if (width > 560) expect(new URL(page.url()).searchParams.get("q")).toBe("cross-form-year-check");
    await expect(year).toBeFocused();

    const validRequest = page.waitForRequest(request => {
      const url = new URL(request.url());
      return url.pathname === "/api/movies/search" && url.searchParams.get("year") === "2000";
    });
    // On wide desktop the filter form applies valid changes immediately; on
    // phone the query form submits them. Start observing before changing year
    // so both paths are covered without racing the desktop request.
    await year.fill("2000");
    if (width <= 560) await querySubmit.click();
    const requestUrl = new URL((await validRequest).url());
    expect(requestUrl.searchParams.get("q")).toBe("cross-form-year-check");
    await expect(page).toHaveURL(/year=2000/);
  });
}

for (const width of [1440, 1920]) {
  test(`wide catalog search and sort can be edited at ${width}px`, async ({ page }) => {
    await mockFilmCatalog(page);
    await page.route(url => url.pathname === "/api/movies/search" && url.searchParams.get("minRating") === "8", route =>
      route.fulfill({ json: { ...emptyMoviePage, totalElements: 1, totalPages: 1, content: [{ ...catalogMovie, rating: 8.5, ratingSource: "TMDB" }] } }));
    await page.route("**/api/tmdb/movies/search**", route => route.fulfill({ json: tmdbSearchPage }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/en/films?q=Send+Help&year=2026&minRating=3&sort=rating_desc");

    const trigger = page.locator('button[aria-controls="film-filter-controls"]');
    await expect(trigger).toHaveAccessibleName("Filters");
    await trigger.press("Enter");
    const query = page.getByRole("textbox", { name: "Search films", exact: true });
    const sort = page.getByRole("combobox", { name: "Sort by", exact: true });
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(query).toBeFocused();
    await expect(query).toHaveValue("Send Help");
    await expect(sort).toHaveValue("rating_desc");

    await query.fill("Arrival");
    await query.press("Enter");
    await expect(page).toHaveURL("/en/films?q=Arrival&year=2026&minRating=3&sort=rating_desc");
    await sort.selectOption("title_asc");
    await expect(page).toHaveURL("/en/films?q=Arrival&year=2026&minRating=3&sort=title_asc");
    const rating = page.locator("#film-search-rating");
    await expect(rating.locator('option[value="8"]')).toHaveText("8+");
    const highRatingRequest = page.waitForRequest(request => {
      const url = new URL(request.url());
      return url.pathname === "/api/movies/search" && url.searchParams.get("minRating") === "8";
    });
    await rating.selectOption("8");
    expect(new URL((await highRatingRequest).url()).searchParams.get("q")).toBe("Arrival");
    await expect(rating).toHaveValue("8");
    await expect(page).toHaveURL("/en/films?q=Arrival&year=2026&minRating=8&sort=title_asc");
    const film = page.locator("article").filter({ has: page.getByRole("link", { name: `${catalogMovie.title} Poster`, exact: true }) });
    await expect(film.getByText("8.5 TMDB", { exact: false })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(query).toBeHidden();
    await expect(sort).toBeHidden();
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  });
}

test("sorting keeps the fractional rating from a catalog link", async ({ page }) => {
  await mockFilmCatalog(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/uk/films?minRating=7.5");
  await page.locator('button[aria-controls="film-filter-controls"]').click();

  const rating = page.locator("#film-search-rating");
  await expect(rating).toHaveValue("7.5");
  await expect(rating.locator("option:checked")).toHaveText("7,5+");
  const sortedRequest = page.waitForRequest(request => {
    const url = new URL(request.url());
    return url.pathname === "/api/movies/search" && url.searchParams.get("sort") === "rating_desc";
  });
  await page.locator("#film-search-sort").selectOption("rating_desc");
  expect(new URL((await sortedRequest).url()).searchParams.get("minRating")).toBe("7.5");
  await expect(page).toHaveURL("/uk/films?minRating=7.5&sort=rating_desc");
  await page.reload();
  await expect(rating).toHaveValue("7.5");
});

test("mobile film filters return focus to the trigger after Escape", async ({ page }) => {
  await page.route("**/api/genres", route => route.fulfill({ json: [{ id: 18, name: "Drama" }] }));
  await page.route("**/api/movies/search**", route => route.fulfill({ json: {
    content: [], number: 0, size: 12, totalElements: 0, totalPages: 0,
  } }));
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/uk/films");

  const trigger = page.locator('button[aria-controls="film-filter-controls"]');
  await expect(trigger).toHaveAccessibleName("Фільтри");
  await expect(page.locator("#film-search-genre")).toBeEnabled();
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#film-search-query")).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
});

test("mobile films canvas keeps the Figma poster rail geometry", async ({ page }) => {
  await mockFilmCatalog(page);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/uk/films");

  await expect(page.getByRole("banner").getByRole("link", { name: "REWIND", exact: true })).toHaveCount(0);
  await expect(page.getByRole("banner").getByRole("button", { name: "Меню", exact: true })).toHaveCount(0);
  const posterLink = page.getByRole("region", { name: "Фільми" }).locator("article").first().getByRole("link").first();
  await expect(posterLink).toBeVisible();

  const poster = await posterLink.boundingBox();
  expect(Math.round(poster?.width ?? 0)).toBe(79);
  expect(Math.round(poster?.height ?? 0)).toBe(116);
  await expect(posterLink).toHaveCSS("border-radius", "10px");
  expect((await page.locator('button[aria-controls="film-filter-controls"]').boundingBox())!.width).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("malformed film page URLs normalize before requesting catalog results", async ({ page }) => {
  await mockFilmCatalog(page);
  const requests: URL[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname === "/api/movies/search") requests.push(url);
  });

  for (const malformedPage of ["1.5", "Infinity", "-1", "not-a-page", "9007199254740992", "2147483648"]) {
    const before = requests.length;
    const response = page.waitForResponse(item => new URL(item.url()).pathname === "/api/movies/search");
    await page.goto(`/uk/films?sort=title_asc&page=${encodeURIComponent(malformedPage)}`);
    expect((await response).ok(), `Normalized ${malformedPage} must receive a successful catalog response`).toBe(true);
    await expect(page).toHaveURL(/sort=title_asc&page=0$/);
    expect(requests.slice(before).length).toBeGreaterThan(0);
    expect(requests.slice(before).every(url => url.searchParams.get("page") === "0")).toBe(true);
    expect(requests.slice(before).every(url => url.searchParams.get("sort") === "title_asc")).toBe(true);
    await expect(page.getByRole("alert")).toHaveCount(0);
  }
});

test("valid film page URL and sort survive unchanged", async ({ page }) => {
  await mockFilmCatalog(page);
  const validPage = 1;
  const response = page.waitForResponse(item => new URL(item.url()).pathname === "/api/movies/search");
  await page.goto(`/uk/films?sort=title_asc&page=${validPage}`);
  const result = await response;
  expect(result.ok()).toBe(true);
  expect(new URL(result.url()).searchParams.get("page")).toBe(String(validPage));
  await expect(page).toHaveURL(new RegExp(`sort=title_asc&page=${validPage}$`));
  await expect(page.locator("#film-search-sort")).toHaveValue("title_asc");
});

for (const [source, width, useBrowserBack] of [
  ["catalog", 393, true], ["catalog", 1440, false], ["search", 393, false], ["search", 1440, true],
] as const) test(`${source} returns focus to the opened film at ${width}px by ${useBrowserBack ? "browser" : "film detail"} Back`, async ({ page }) => {
  const films = Array.from({ length: 24 }, (_, index) => ({
    ...catalogMovie, id: catalogMovie.id + index, title: `Film for return ${index + 1}`,
  }));
  const film = films[20];
  await mockFilmCatalog(page);
  await page.route("**/api/movies/search**", route => route.fulfill({ json: {
    ...emptyMoviePage, content: films, number: 1, totalPages: 2, totalElements: 48, size: 24,
  } }));
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults, films: { ...emptyMoviePage, content: films, totalElements: films.length },
  } }));
  await page.route(`**/api/movies/${film.id}/details`, route => route.fulfill({ json: {
    ...film, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [],
  } }));
  await page.route(`**/api/movies/${film.id}/reviews?**`, route => route.fulfill({ json: emptyMoviePage }));
  await page.setViewportSize({ width, height: 852 });
  const url = source === "catalog" ? "/en/films?genreId=18&sort=title_asc&page=1" : "/en/search?q=Film&tab=films";
  await page.goto(url);
  const result = page.getByRole("link", { name: `${film.title} Poster`, exact: true });
  await result.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: film.title })).toBeVisible();
  if (useBrowserBack) await page.goBack();
  else await page.getByRole("main").getByRole("link", { name: source === "catalog" ? "Films" : "Search", exact: true }).click();
  await expect(page).toHaveURL(url);
  await expect(result).toBeFocused();
  await expect(result).toBeInViewport();
});

test("quick browser Back restores the search poster before the film screen loads", async ({ page }) => {
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults, films: { ...emptyMoviePage, content: [catalogMovie], totalElements: 1 },
  } }));
  let releaseFilm!: () => void;
  const pendingFilm = new Promise<void>(resolve => { releaseFilm = resolve; });
  await page.route(url => /\/(?:src\/pages\/MovieDetails\.tsx|assets\/MovieDetails-[\w-]+\.js)$/.test(url.pathname), async route => {
    await pendingFilm;
    await route.continue();
  });
  await page.setViewportSize({ width: 393, height: 852 });
  const search = "/en/search?q=Film";
  await page.goto(search);
  const panel = page.getByRole("tabpanel");
  const poster = panel.getByRole("link", { name: `${catalogMovie.title} Poster`, exact: true });
  await expect(poster).toBeVisible();
  await panel.focus();
  try {
    // A mobile WebKit tap can activate the poster while focus stays on its panel.
    await poster.evaluate((link: HTMLElement) => link.click());
    await expect(page).toHaveURL(new RegExp(`/films/${catalogMovie.id}/?$`));
    await expect(panel).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(search);
    await expect(poster).toBeFocused();
    await expect(poster).toBeInViewport();
  } finally {
    releaseFilm();
  }
});

test("returning from a film restores an expanded global-search review result", async ({ page }) => {
  const reviews = Array.from({ length: 4 }, (_, index) => ({
    id: 920_000 + index, movieId: catalogMovie.id, movieTitle: catalogMovie.title, moviePhotoUrl: null,
    userId: 31, username: "reviewer", userAvatarUrl: null, content: `Review ${index + 1}`,
    rating: 4, createdAt: "2026-01-02T00:00:00Z",
  }));
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults, reviews: { content: reviews, totalElements: reviews.length },
  } }));
  await page.route(`**/api/movies/${catalogMovie.id}/details`, route => route.fulfill({ json: {
    ...catalogMovie, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [],
  } }));
  await page.route(`**/api/movies/${catalogMovie.id}/reviews?**`, route => route.fulfill({ json: emptyMoviePage }));
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/search?q=Film");
  const review = page.locator("#reviews article").filter({ hasText: "Review 4" });
  await expect(review).toBeHidden();
  await page.getByRole("button", { name: /Show more/ }).click();
  const poster = review.getByRole("link", { name: `Poster ${catalogMovie.title}`, exact: true });
  await poster.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: catalogMovie.title })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL("/en/search?q=Film");
  await expect(poster).toBeFocused();
  await expect(poster).toBeInViewport();
});

test("a delayed return to global search respects focus moved while loading", async ({ page }) => {
  let releaseResults!: () => void;
  const pendingResults = new Promise<void>(resolve => { releaseResults = resolve; });
  let returning = false;
  await page.route("**/api/search/global?**", async route => {
    if (returning) await pendingResults;
    return route.fulfill({ json: {
      ...emptyGlobalResults, films: { ...emptyMoviePage, content: [catalogMovie], totalElements: 1 },
    } });
  });
  await page.route(`**/api/movies/${catalogMovie.id}/details`, route => route.fulfill({ json: {
    ...catalogMovie, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [],
  } }));
  await page.route(`**/api/movies/${catalogMovie.id}/reviews?**`, route => route.fulfill({ json: emptyMoviePage }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/search?q=Film&tab=films");
  const poster = page.getByRole("link", { name: `${catalogMovie.title} Poster`, exact: true });
  await poster.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: catalogMovie.title })).toBeVisible();
  returning = true;
  const query = page.locator("#global-search-query");
  try {
    await page.goBack();
    await query.focus();
    await expect(query).toBeFocused();
  } finally {
    releaseResults();
  }
  await expect(poster).toBeVisible();
  await expect(query).toBeFocused();
});

test("the mobile film detail back button restores catalog filters and the result page", async ({ page }) => {
  await mockFilmCatalog(page);
  const secondMovie = { ...catalogMovie, id: catalogMovie.id + 1, title: "Similar Film" };
  const thirdMovie = { ...catalogMovie, id: catalogMovie.id + 2, title: "Third Film" };
  const journey = [catalogMovie, secondMovie, thirdMovie];
  for (const [index, movie] of journey.entries()) {
    await page.route(`**/api/movies/${movie.id}/details`, route => route.fulfill({ json: {
      ...movie, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: journey.slice(index + 1, index + 2),
    } }));
    await page.route(`**/api/movies/${movie.id}/reviews?**`, route => route.fulfill({ json: emptyMoviePage }));
  }
  await page.setViewportSize({ width: 393, height: 900 });
  const catalog = "/en/films?genreId=18&year=2024&sort=title_asc&page=1";
  const poster = page.getByRole("link", { name: `${catalogMovie.title} Poster`, exact: true });
  await page.goto(catalog);
  await poster.click();
  await expect(page.getByRole("heading", { level: 1, name: catalogMovie.title })).toBeVisible();
  for (const movie of [secondMovie, thirdMovie]) {
    await page.getByRole("link", { name: movie.title, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: movie.title })).toBeVisible();
  }
  for (const [movie, selected] of [[secondMovie, thirdMovie], [catalogMovie, secondMovie]]) {
    await page.getByRole("main").getByRole("link", { name: "Back to film", exact: true }).click({ timeout: 5000 });
    await expect(page).toHaveURL(`/en/films/${movie.id}#similar-title`);
    await expect(page.getByRole("link", { name: selected.title, exact: true })).toBeFocused();
  }
  await page.getByRole("main").getByRole("link", { name: "Films", exact: true }).click();
  await expect(page).toHaveURL(catalog);
  await expect(poster).toBeFocused();
  await expect(poster).toBeInViewport();
});

for (const tab of ["films", "people"] as const) {
  test(`mobile ${tab} result returns to the same global search`, async ({ page }) => {
    await page.route("**/api/search/global?**", route => route.fulfill({ json: {
      ...emptyGlobalResults,
      films: { ...emptyMoviePage, content: [catalogMovie], totalElements: 1 },
      people: [{ id: 85, name: "Brad Pitt", type: "ACTOR", photoUrl: null }],
    } }));
    await page.route(`**/api/movies/${catalogMovie.id}/details`, route => route.fulfill({ json: {
      ...catalogMovie, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [],
    } }));
    await page.route(`**/api/movies/${catalogMovie.id}/reviews?**`, route => route.fulfill({ json: emptyMoviePage }));
    await page.route("**/api/actors/85?**", route => route.fulfill({ json: { id: 85, name: "Brad Pitt", type: "ACTOR", photoUrl: null, films: [] } }));
    await page.route("**/api/genres", route => route.fulfill({ json: [] }));
    await page.setViewportSize({ width: 393, height: 900 });
    const searchPath = `/en/search?q=Brad+Pitt&tab=${tab}`;
    await page.goto(searchPath);
    const main = page.getByRole("main");
    const result = main.getByRole("link", { name: tab === "films" ? `${catalogMovie.title} Poster` : /Brad Pitt.*Cast/ });
    await result.click();
    await expect(main.getByRole("heading", { level: 1, name: tab === "films" ? catalogMovie.title : "Brad Pitt" })).toBeVisible();
    const back = main.getByRole("link", { name: /^(Search|Films)$/ });
    await expect(back).toHaveAttribute("href", searchPath);
    await back.click();
    await expect(page).toHaveURL(searchPath);
    await expect(result).toBeVisible();
    await expect(result).toBeFocused();
  });
}

for (const width of [393, 1440]) test(`films and reviews opened from review results return to the same search tab at ${width}px`, async ({ page }) => {
  const review = {
    id: 980201, movieId: catalogMovie.id, movieTitle: catalogMovie.title, moviePhotoUrl: null,
    userId: 31, username: "reviewer", userAvatarUrl: null, content: "An excellent cast.",
    rating: 4, createdAt: "2026-01-02T00:00:00Z",
  };
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults, reviews: { content: [review], totalElements: 1 },
  } }));
  await page.route(`**/api/reviews/${review.id}`, route => route.fulfill({ json: {
    ...review, author: { id: 31, username: "reviewer" }, movie: catalogMovie, likes: 0, likedBy: [],
  } }));
  await page.route(`**/api/movies/${catalogMovie.id}/details`, route => route.fulfill({ json: {
    ...catalogMovie, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [],
  } }));
  await page.route(`**/api/movies/${catalogMovie.id}/reviews?**`, route => route.fulfill({ json: emptyMoviePage }));
  await page.setViewportSize({ width, height: 900 });
  const searchPath = "/en/search?q=excellent+cast&tab=reviews";
  await page.goto(searchPath);
  const main = page.getByRole("main");
  const reviewLink = main.getByRole("link", { name: review.content, exact: true });
  await reviewLink.click();
  await expect(main.getByRole("heading", { level: 1, name: catalogMovie.title })).toBeVisible();
  await page.reload();
  const back = main.getByRole("link", { name: "Search", exact: true });
  await expect(back).toHaveAttribute("href", searchPath);
  await back.click();
  await expect(page).toHaveURL(searchPath);
  await expect(reviewLink).toBeVisible();
  await expect(reviewLink).toBeFocused();

  await main.getByRole("link", { name: catalogMovie.title, exact: true }).click();
  await expect(main.getByRole("heading", { level: 1, name: catalogMovie.title })).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(searchPath);
  await expect(reviewLink).toBeVisible();

  await reviewLink.click();
  await main.getByRole("heading", { level: 1, name: catalogMovie.title }).getByRole("link").click();
  await back.click();
  await expect(page).toHaveURL(searchPath);
  await expect(reviewLink).toBeFocused();
});

test("returning from a reloaded Journal article focuses the search result", async ({ page }) => {
  const article = {
    id: 980303, slug: "sound-in-film", language: "en", category: "news",
    title: "Sound in film", excerpt: "An article on sound.", content: "Article body.",
    publishedAt: "2026-01-02T00:00:00Z", creditLine: null, coverUrl: null, audioUrl: null,
  };
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    ...emptyGlobalResults, journal: { content: [article], totalElements: 1 },
  } }));
  await page.route(`**/api/journal/articles/${article.slug}?**`, route => route.fulfill({ json: article }));
  await page.setViewportSize({ width: 393, height: 900 });
  const searchPath = "/en/search?q=sound&tab=journal";
  await page.goto(searchPath);
  const main = page.getByRole("main");
  const result = main.getByRole("link", { name: /Sound in film/ });
  await result.click();
  const title = main.getByRole("heading", { name: article.title, level: 1 });
  await expect(title).toBeVisible();
  await page.reload();
  await expect(title).toBeVisible();
  await main.getByRole("link", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(searchPath);
  await expect(result).toBeFocused();
});

for (const width of [393, 1440]) test(`public lists and profiles return to their source search at ${width}px`, async ({ page }) => {
  const person = { id: 980301, username: "film-club", displayName: "Film Club", avatarUrl: null };
  const list = { id: 980302, name: "Film Club Picks", ownerUsername: person.username, itemCount: 0, previewMovies: [] };
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/search/global") return route.fulfill({ json: {
      ...emptyGlobalResults, users: { content: [person], totalElements: 1 }, lists: { content: [list], totalElements: 1 },
    } });
    if (pathname === `/api/users/${person.id}/profile`) return route.fulfill({ json: {
      ...person, hq: false, socialLinks: [], ratingDistribution: [], recentReviews: [], lists: [],
      stats: { watched: 0, ratings: 0, reviews: 0, watchlist: 0, favorites: 0 },
    } });
    if (pathname === `/api/lists/public/${list.id}`) return route.fulfill({ json: {
      ...list, ownerId: person.id, ownerAvatarUrl: null, tags: [], movies: [], likeCount: 0, publishedAt: "2026-01-02T00:00:00Z",
    } });
    if (pathname === "/api/users/me" || pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: emptyMoviePage });
  });
  await page.setViewportSize({ width, height: 900 });
  for (const [tab, title, route] of [
    ["lists", list.name, `/en/lists/public/${list.id}`],
    ["users", person.displayName, `/en/users/${person.id}`],
  ]) {
    const destination = `/en/search?q=Film+Club&tab=${tab}`;
    await page.goto(destination);
    const main = page.getByRole("main");
    const result = main.locator(`a[href="${route}"]`);
    await result.click();
    await expect(main.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
    const back = main.getByRole("link", { name: "Search", exact: true });
    await expect(back).toHaveAttribute("href", destination);
    await back.click();
    await expect(page).toHaveURL(destination);
    await expect(result).toBeVisible();
    await expect(result).toBeFocused();
    if (tab === "users") {
      await result.press("Enter");
      await expect(main.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(destination);
      await expect(result).toBeFocused();
    }
  }
});

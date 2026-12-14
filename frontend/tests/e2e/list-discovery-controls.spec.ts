import { expect, test, type Page } from "@playwright/test";
import { cleanupDisposableAccount } from "./helpers";

test("tag conflicts use the real recent feed and preserve browser history", async ({ page, baseURL }) => {
  test.setTimeout(60_000);
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const username = `tag${suffix.slice(-12)}`;
  const email = `${username}@example.invalid`;
  const password = "E2e-password-123!";
  const tag = `tag${suffix}`.padEnd(50, "x");
  const listName = `Tagged list ${suffix}`;
  const otherListName = `Unrelated list ${suffix}`;
  const csrfHeaders = async () => {
    expect((await page.request.get("/api/auth/csrf")).ok()).toBe(true);
    const cookie = (await page.context().cookies()).find(item => item.name === "XSRF-TOKEN");
    expect(cookie).toBeTruthy();
    return { "X-XSRF-TOKEN": decodeURIComponent(cookie!.value) };
  };
  expect((await page.request.post("/api/auth/register", {
    headers: await csrfHeaders(), data: { username, email, password },
  })).ok()).toBe(true);

  try {
    expect((await page.request.post("/api/auth/login", {
      headers: await csrfHeaders(), data: { email, password },
    })).ok()).toBe(true);
    for (const [name, tags] of [[listName, [tag]], [otherListName, []]] as const) {
      expect((await page.request.post("/api/lists", {
        headers: await csrfHeaders(), data: { name, description: "Disposable tag filter check", isPublic: true, tags, movieIds: [5] },
      })).ok()).toBe(true);
    }

    await checkTaggedHistory(page, tag, listName, otherListName);
  } finally {
    await cleanupDisposableAccount(baseURL, email, password);
  }
});

test("isolated Edge tagged lists keep private lists out of guest results and preserve history", async ({ page }) => {
  const tag = process.env.E2E_EDGE_LIST_TAG;
  test.skip(!tag, "Run verify-supabase-review-rls.ps1 -CheckTaggedLists with the disposable Edge stack.");
  test.setTimeout(60_000);
  await checkTaggedHistory(page, tag!, "Tagged film picks", "Unrelated film picks");
});

async function checkTaggedHistory(page: Page, tag: string, listName: string, otherListName: string) {
  const feedRequests: URL[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (/^\/api\/lists\/public(?:\/(?:popular|recently-liked|team))?$/.test(url.pathname)) feedRequests.push(url);
  });

  for (const [feed, lang, width] of [["popular", "uk", 320], ["recently-liked", "en", 393], ["team", "uk", 768]] as const) {
    await page.setViewportSize({ width, height: 900 });
    const previousUrl = `/${lang}/lists/discover?feed=${feed}`;
    await page.goto(previousUrl);
    await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
    const before = feedRequests.length;
    const taggedResponse = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.pathname === "/api/lists/public" && url.searchParams.get("tag") === tag;
    });
    await page.goto(`/${lang}/lists/discover?feed=${feed}&tag=${tag}&source=external#lists-grid-heading`);
    const response = await taggedResponse;
    expect(response.ok()).toBe(true);
    const results = await response.json();
    expect(results.totalElements).toBe(1);
    expect(results.content.map((list: { name: string }) => list.name)).toEqual([listName]);
    await expect(page).toHaveURL(new RegExp(`/${lang}/lists/discover\\?feed=recent&tag=${tag}&source=external#lists-grid-heading$`));
    await expect(page.getByRole("heading", { name: listName })).toBeVisible();
    await expect(page.getByRole("heading", { name: otherListName })).toHaveCount(0);
    expect(feedRequests.slice(before).length).toBeGreaterThan(0);
    expect(feedRequests.slice(before).every(url => url.pathname === "/api/lists/public" && url.searchParams.get("tag") === tag)).toBe(true);
    const title = page.getByRole("heading", { name: listName }).getByRole("link");
    await title.click();
    await expect(page).toHaveURL(/\/lists\/public\/\d+$/);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`feed=recent&tag=${tag}&source=external#lists-grid-heading$`));
    await expect(title).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${previousUrl.replace("?", "\\?")}$`));
  }
}

test("long public list tags fit mobile and desktop widths", async ({ page }) => {
  const tag = "a".repeat(50);
  const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 12 };
  let taggedFeedRequested = false;
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === "/api/tags/popular") return route.fulfill({ json: [] });
    if (url.pathname === "/api/lists/public") {
      taggedFeedRequested ||= url.searchParams.get("tag") === tag;
      return route.fulfill({ json: emptyPage });
    }
    return route.fulfill({ json: [] });
  });

  for (const width of [320, 393, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const response = page.waitForResponse(item => {
      const url = new URL(item.url());
      return url.pathname === "/api/lists/public" && url.searchParams.get("tag") === tag;
    });
    await page.goto(`/uk/lists/discover?feed=recent&tag=${tag}`);
    expect((await response).ok()).toBe(true);
    const filter = page.locator("#lists-grid-heading [class*='taggedHeadingTag']");
    await expect(filter).toHaveText(tag);
    const bounds = await filter.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, viewport: innerWidth, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(bounds.viewport + 1);
    expect(bounds.overflow, `List tag at ${width}px must not overflow`).toBeLessThanOrEqual(1);
  }
  expect(taggedFeedRequested).toBe(true);
});

test("unfiltered public list feed selection maps to the expected API endpoint", async ({ page }) => {
  const requests: URL[] = [];
  const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 0 };
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === "/api/tags/popular") return route.fulfill({ json: [] });
    if (url.pathname === "/api/tmdb/movies/discover") return route.fulfill({ json: emptyPage });
    if (url.pathname === "/api/lists/public" || /^\/api\/lists\/public\/(?:popular|recently-liked|team|featured)$/.test(url.pathname)) {
      requests.push(url);
      return route.fulfill({ json: emptyPage });
    }
    return route.fulfill({ json: [] });
  });

  for (const feed of ["recent", "popular", "recently-liked", "team", "featured"]) {
    const endpoint = feed === "recent" ? "/api/lists/public" : `/api/lists/public/${feed}`;
    const response = page.waitForResponse(item => new URL(item.url()).pathname === endpoint);
    await page.goto(`/en/lists/discover?feed=${feed}`);
    const result = await response;
    expect(result.ok()).toBe(true);
    expect(new URL(result.url()).searchParams.has("tag")).toBe(false);
    expect(requests.some(url => url.pathname === endpoint && !url.searchParams.has("tag"))).toBe(true);
    await expect(page).toHaveURL(new RegExp(`feed=${feed}$`));
    await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
    await expect(page.getByRole("alert")).toHaveCount(0);
  }
});

test("returning through films and a public list keeps its discovery page, filter and film focus", async ({ page }) => {
  const film = { id: 986410, title: "Featured from the list", photoUrl: null, rating: null, releaseDate: null };
  const firstFilm = { ...film, id: 986409, title: "First film on the list" };
  const similar = { ...film, id: 986411, title: "Similar to the list film" };
  let filmUnavailable = false;
  const lists = ["First page list", "Second page list"].map((name, index) => ({
    id: 986300 + index, name, description: null, ownerId: 986100, ownerUsername: "reader",
    ownerAvatarUrl: null, tags: [], likeCount: 0, itemCount: 2, previewMovies: [],
    publishedAt: "2026-11-14T00:00:00Z", movies: [firstFilm, film],
  }));
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === `/api/movies/${film.id}/details` || url.pathname === `/api/movies/${similar.id}/details`) {
      if (filmUnavailable) return route.fulfill({ status: 503, json: {} });
      const selectedFilm = url.pathname.includes(String(film.id)) ? film : similar;
      return route.fulfill({ json: {
        ...selectedFilm, genres: [], actors: [], directors: [], producers: [], externalRatings: [],
        similarMovies: selectedFilm === film ? [similar] : [],
      } });
    }
    if (/^\/api\/movies\/\d+\/reviews$/.test(url.pathname)) {
      return route.fulfill({ json: { content: [], number: 0, totalPages: 0, totalElements: 0 } });
    }
    if (url.pathname === "/api/lists/public" || url.pathname === "/api/lists/public/popular") {
      const number = Number(url.searchParams.get("page") ?? 0);
      return route.fulfill({ json: { content: lists.slice(number, number + 1), number, totalPages: 2, totalElements: 2 } });
    }
    const detail = lists.find(list => url.pathname === `/api/lists/public/${list.id}`);
    return route.fulfill({ json: detail ?? [] });
  });
  for (const filter of ["feed=popular", "feed=recent&tag=drama"]) {
    await page.setViewportSize({ width: 393, height: 900 });
    const discovery = `/en/lists/discover?${filter}`;
    await page.goto(discovery);
    await expect(page.getByRole("heading", { name: "First page list" })).toBeVisible();
    await page.getByRole("navigation", { name: "Public list pages" }).getByRole("button", { name: "Next", exact: true }).click();
    const secondList = page.getByRole("heading", { level: 2, name: /Second page list/ }).getByRole("link");
    const secondListPoster = page.locator('a[aria-label="Second page list"]');
    await secondList.click();
    await expect(page.getByRole("heading", { level: 1, name: "Second page list" })).toBeVisible();
    await page.goBack();
    await expect(secondList).toBeVisible();
    await expect(page).toHaveURL(`${discovery}&page=2`);
    await expect(secondList).toBeFocused();

    await secondListPoster.click();
    if (filter.includes("drama")) {
      await page.setViewportSize({ width: 1440, height: 900 });
      filmUnavailable = true;
    }
    const filmPoster = page.getByRole("link", { name: `${film.title} Poster`, exact: true });
    if (!filmUnavailable) {
      await filmPoster.press("Enter");
      await expect(page.getByRole("heading", { level: 1, name: film.title })).toBeVisible();
      await page.goBack();
      await expect(filmPoster).toBeFocused();
    }
    await filmPoster.click();
    if (filmUnavailable) {
      await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    } else {
      await expect(page.getByRole("heading", { level: 1, name: film.title })).toBeVisible();
      await expect(page.getByRole("main").getByRole("link", { name: "Back to list", exact: true })).toBeVisible();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole("main").getByRole("link", { name: similar.title, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: similar.title })).toBeVisible();
      await page.getByRole("main").getByRole("link", { name: "Back to film", exact: true }).click();
      await expect(page).toHaveURL(`/en/films/${film.id}#similar-title`);
      await expect(page.getByRole("heading", { level: 1, name: film.title })).toBeVisible();
    }
    const backToList = page.getByRole("main").getByRole("link", { name: "Back to list", exact: true });
    await expect(backToList).toHaveAttribute("href", "/en/lists/public/986301");
    await backToList.click();
    await expect(page.getByRole("heading", { level: 1, name: "Second page list" })).toBeVisible();
    await expect(filmPoster).toBeFocused();
    await page.getByRole("main").getByRole("link", { name: "Collections", exact: true }).click();
    await expect(secondList).toBeVisible();
    await expect(page).toHaveURL(`${discovery}&page=2`);
    await expect(secondListPoster).toBeFocused();
  }

  await page.goto("/en/lists/discover?feed=popular&tag=drama&page=9&source=fixture#lists-grid-heading");
  await expect(page).toHaveURL("/en/lists/discover?feed=recent&tag=drama&page=2&source=fixture#lists-grid-heading");
  await expect(page.getByRole("heading", { level: 2, name: /Second page list/ })).toBeVisible();
});

test("public lists landing keeps its section layout and returns to the selected feed card", async ({ page }) => {
  const lists = ["Featured", "Popular", "Liked", "Crew"].map((name, index) => ({
    id: 986000 + index,
    name: `${name} list`,
    description: "A curated film collection.",
    ownerId: 986100 + index,
    ownerUsername: `reader-${index}`,
    tags: [],
    likeCount: 2,
    itemCount: 2,
    previewMovies: [],
  }));
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === "/api/tags/popular") return route.fulfill({ json: [{ id: 986200, name: "Drama", slug: "drama" }] });
    if (["/api/lists/public/featured", "/api/lists/public/team", "/api/lists/public/popular", "/api/lists/public/recently-liked", "/api/lists/public"].includes(url.pathname)) {
      const index = url.pathname.endsWith("/featured") ? 0 : url.pathname.endsWith("/popular") ? 1 : url.pathname.endsWith("/recently-liked") ? 2 : 3;
      const content = index === 1 ? [lists[0], lists[1]] : [lists[index]];
      return route.fulfill({ json: { content, totalPages: 1, totalElements: content.length, number: 0, size: 6 } });
    }
    if (url.pathname === `/api/lists/public/${lists[0].id}`) {
      return route.fulfill({ json: { ...lists[0], publishedAt: "2026-11-14T00:00:00Z", movies: [] } });
    }
    return route.fulfill({ json: [] });
  });
  for (const width of [393, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/en/lists/discover");
    const main = page.getByRole("main");
    await expect(main).toHaveAttribute("aria-busy", "false");
    await expect(main.getByRole("navigation", { name: "List feeds", exact: true })).toHaveCount(0);
    for (const [href, expectedCount] of [
      ["/en/lists/discover?feed=featured", 1],
      ["/en/lists/discover?feed=popular", 1],
      ["/en/lists/discover?feed=recently-liked", 1],
      ["/en/lists/discover?feed=team", 1],
    ] as const) {
      await expect(main.locator(`a[href="${href}"]`).filter({ hasText: "View all" })).toHaveCount(expectedCount);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `Public lists landing must not overflow at ${width}px`).toBeLessThanOrEqual(1);
    const popularPoster = main.locator('section[aria-labelledby="landing-popular-heading"] a[aria-label="Featured list"]');
    await popularPoster.press("Enter");
    await expect(main.getByRole("heading", { name: "Featured list", level: 1 })).toBeVisible();
    await page.goBack();
    await expect(popularPoster).toBeFocused();
  }
});

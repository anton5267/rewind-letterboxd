import { expect, test, type Page, type Route } from "@playwright/test";

async function mockCommunityDirectory(page: Page, directory: (url: URL, route: Route) => Promise<void>, failHq = false) {
  let hqAttempts = 0;
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me" || url.pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === "/api/users/hq") {
      if (failHq && ++hqAttempts === 1) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { content: [], number: 0, totalPages: 0, totalElements: 0 } });
    }
    if (url.pathname === "/api/users/directory") return directory(url, route);
    if (url.pathname === "/api/users/popular-reviewers/page") return route.fulfill({ json: { content: [], number: 0, totalPages: 0, totalElements: 0 } });
    if (url.pathname === "/api/users/701/profile") return route.fulfill({ json: {
      id: 701, username: "reader-1", displayName: "Cinema second", avatarUrl: null, hq: false,
      stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
      ratingDistribution: [], socialLinks: [], lists: [], recentReviews: [],
    } });
    if (url.pathname.startsWith("/api/users/701/")) return route.fulfill({ json: { content: [], number: 0, totalPages: 0, totalElements: 0 } });
    return route.fulfill({ json: [] });
  });
}

function directoryPage(number: number, displayName: string) {
  return {
    number, size: 14, totalPages: 3, totalElements: 30,
    content: [{ id: 700 + number, username: `reader-${number}`, displayName, avatarUrl: null }],
  };
}

test("Community corrects a stale page while preserving the directory search", async ({ page }) => {
  const requestedPages: number[] = [];
  await mockCommunityDirectory(page, (url, route) => {
    const number = Number(url.searchParams.get("page"));
    requestedPages.push(number);
    const query = url.searchParams.get("q");
    return route.fulfill({ json: {
      ...directoryPage(number, `${query} reader ${number + 1}`), totalPages: 2, totalElements: 2,
    } });
  });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/community?q=Cinema&page=9");

  const directory = page.getByRole("region", { name: "All users" });
  await expect(directory.getByRole("link", { name: "Cinema reader 1 @reader-0", exact: true })).toBeVisible();
  await expect(directory.getByRole("link", { name: "Cinema reader 2 @reader-1", exact: true })).toBeVisible();
  await expect(page).toHaveURL("/en/community?q=Cinema&page=2");
  await expect(directory.getByRole("button", { name: "View More", exact: true })).toHaveCount(0);
  expect(requestedPages.every(number => number === 0 || number === 1)).toBe(true);
  await page.getByRole("link", { name: "View all", exact: true }).click();
  const back = page.locator("main > header").getByRole("link", { name: "Community", exact: true });
  await expect(back).toHaveAttribute("href", "/en/community?q=Cinema&page=2");
});

test("the reviewer directory back control restores the Community search and loaded pages", async ({ page }) => {
  await mockCommunityDirectory(page, (url, route) => {
    const number = Number(url.searchParams.get("page") ?? 0);
    const query = url.searchParams.get("q") || "All";
    return route.fulfill({ json: directoryPage(number, `${query} ${number === 0 ? "first" : "second"}`) });
  });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/community?q=Cinema&page=2");
  const second = page.getByRole("link", { name: "Cinema second @reader-1", exact: true });
  await expect(second).toBeVisible();
  await page.getByRole("link", { name: "View all", exact: true }).click();
  const back = page.locator("main > header").getByRole("link", { name: "Community", exact: true });
  await expect(back).toHaveAttribute("href", "/en/community?q=Cinema&page=2");
  await page.reload();
  await page.getByRole("button", { name: "Filter reviewers" }).click();
  await page.getByRole("searchbox", { name: "Search reviewers" }).fill("Other");
  await expect(page).toHaveURL(/[?&]q=Other(?:&|$)/);
  await expect(back).toHaveAttribute("href", "/en/community?q=Cinema&page=2");
  await back.click();
  await expect(page).toHaveURL("/en/community?q=Cinema&page=2");
  await expect(second).toBeVisible();
});

test("Community restores member focus when a profile opens before the search rerenders", async ({ page }) => {
  await mockCommunityDirectory(page, (_url, route) => route.fulfill({ json: {
    ...directoryPage(0, "Cinema second"),
    totalPages: 1,
    totalElements: 1,
    content: [{ id: 701, username: "reader-1", displayName: "Cinema second", avatarUrl: null }],
  } }));
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/community");
  const member = page.getByRole("link", { name: "Cinema second @reader-1", exact: true });
  await expect(member).toBeVisible();
  await page.getByRole("button", { name: "Search users", exact: true }).click();
  await page.getByRole("textbox", { name: "Search users" }).fill("Cinema");
  await member.evaluate(link => {
    document.querySelector<HTMLFormElement>("#community-user-search-form")!.requestSubmit();
    link.focus();
    link.click();
  });
  await expect(page).toHaveURL(/\/users\/701\/?$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/community\/?\?q=Cinema$/);
  await expect(member).toBeFocused();
});

test("Community restores the searched pages after visiting a profile and going back", async ({ page }) => {
  const requests: string[] = [];
  let failNextSecondPage = false;
  await mockCommunityDirectory(page, (url, route) => {
    const number = Number(url.searchParams.get("page") ?? 0);
    const query = url.searchParams.get("q") || "All";
    requests.push(`${query}:${number}`);
    if (failNextSecondPage && number === 1) {
      failNextSecondPage = false;
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({ json: directoryPage(number, `${query} ${number === 0 ? "first" : "second"}`) });
  });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/community");
  const directory = page.getByRole("region", { name: "All users" });
  await directory.getByRole("button", { name: "Search users", exact: true }).click();
  const query = directory.getByRole("textbox", { name: "Search users" });
  await query.fill("Cinema");
  await query.press("Enter");
  const first = directory.getByRole("link", { name: "Cinema first @reader-0", exact: true });
  const second = directory.getByRole("link", { name: "Cinema second @reader-1", exact: true });
  await expect(first).toBeVisible();
  await directory.getByRole("button", { name: "View More", exact: true }).click();
  await second.click();
  await expect(page.getByRole("heading", { name: "Cinema second", exact: true })).toBeVisible();
  await page.goBack();
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  await expect(page).toHaveURL("/en/community?q=Cinema&page=2");
  await second.click();
  await expect(page.getByRole("heading", { name: "Cinema second", exact: true })).toBeVisible();
  const profile = page.getByRole("main");
  await profile.locator("dl").getByRole("link", { name: "Following", exact: true }).click();
  await expect(page).toHaveURL(/view=following/);
  await profile.locator('[class*="collectionToolbar"] a').click();
  await page.setViewportSize({ width: 1440, height: 900 });
  const back = profile.getByRole("link", { name: "Community", exact: true });
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL("/en/community?q=Cinema&page=2");
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  const clear = directory.getByRole("button", { name: "Clear search", exact: true });
  await expect(clear).toBeVisible();
  await expect(directory.getByText("Search results for Cinema", { exact: true })).toBeVisible();
  failNextSecondPage = true;
  await page.reload();
  const retry = directory.getByRole("button", { name: "Retry", exact: true });
  await expect(retry).toBeVisible();
  await expect(first).toBeVisible();
  await retry.press("Enter");
  await expect(second).toBeVisible();
  expect(requests.slice(-3)).toEqual(["Cinema:0", "Cinema:1", "Cinema:1"]);
  await directory.getByRole("button", { name: "Search users", exact: true }).click();
  await expect(query).toHaveValue("Cinema");
  await clear.press("Enter");
  await expect(page).toHaveURL("/en/community");
  await expect(query).toBeFocused();
  await expect(query).toHaveValue("");
  await expect(directory.getByRole("link", { name: "All first @reader-0", exact: true })).toBeVisible();
  await expect(directory.getByRole("link", { name: "All second @reader-1", exact: true })).toHaveCount(0);
});

test("repeating the same community search keeps its matching users visible", async ({ page }) => {
  await mockCommunityDirectory(page, (url, route) => route.fulfill({
    json: directoryPage(0, url.searchParams.get("q") === "Cinema" ? "Cinema reader" : "All readers"),
  }));
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/community");
  const directory = page.getByRole("region", { name: "All users" });
  const search = directory.getByRole("button", { name: "Search users", exact: true });
  await search.press("Enter");
  const query = directory.getByRole("textbox", { name: "Search users" });
  await expect(query).toBeFocused();
  await query.fill("Cinema");
  await query.press("Enter");
  const reader = directory.getByRole("link", { name: "Cinema reader @reader-0", exact: true });
  await expect(reader).toBeVisible();
  await query.press("Enter");
  await expect(reader).toBeVisible();
  await query.press("Escape");
  await expect(query).toHaveCount(0);
  await expect(search).toBeFocused();
  await expect(reader).toBeVisible();
  await directory.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(page).toHaveURL("/en/community");
  await expect(search).toBeFocused();
  await expect(directory.getByRole("link", { name: "All readers @reader-0", exact: true })).toBeVisible();
});

test("Community retries an additional page without hiding or appending duplicate results", async ({ page }) => {
  const requests: number[] = [];
  await mockCommunityDirectory(page, (url, route) => {
    const number = Number(url.searchParams.get("page"));
    requests.push(number);
    if (number === 1 && requests.length === 2) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: directoryPage(number, number === 0 ? "First reader" : "Second reader") });
  }, true);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/community");
  const directory = page.getByRole("region", { name: "All users" });
  const firstReader = directory.getByRole("link", { name: "First reader @reader-0", exact: true });
  const secondReader = directory.getByRole("link", { name: "Second reader @reader-1", exact: true });
  await directory.getByRole("button", { name: "View More", exact: true }).press("Enter");
  const retry = directory.getByRole("button", { name: "Retry", exact: true });
  await expect(retry).toBeFocused();
  await expect(firstReader).toBeVisible();
  await retry.press("Enter");
  await expect(secondReader).toBeFocused();
  expect(requests).toEqual([0, 1, 1]);
  await page.locator("main > div > p[role='alert']").getByRole("button", { name: "Retry" }).click();
  await expect(directory).toHaveAttribute("aria-busy", "false");
  await expect(firstReader).toHaveCount(1);
  await expect(secondReader).toHaveCount(1);
  expect(requests).toEqual([0, 1, 1, 1]);
});

for (const moveFocus of [false, true]) {
  test(`Community ${moveFocus ? "preserves manual focus" : "focuses the first new member"} after loading the last page`, async ({ page }) => {
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await mockCommunityDirectory(page, async (url, route) => {
      const number = Number(url.searchParams.get("page"));
      if (number === 1) await pending;
      return route.fulfill({ json: { ...directoryPage(number, number === 1 ? "Last reader" : "First reader"), totalPages: 2 } });
    });
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto("/en/community");
    const directory = page.getByRole("region", { name: "All users" });
    const search = directory.getByRole("button", { name: "Search users", exact: true });
    const more = directory.getByRole("button", { name: "View More", exact: true });
    try {
      await more.press("Enter");
      await expect(directory.getByRole("button", { name: "Loading...", exact: true })).toBeFocused();
      if (moveFocus) await search.focus();
    } finally {
      release();
    }
    const last = directory.getByRole("link", { name: "Last reader @reader-1", exact: true });
    await expect(last).toBeVisible();
    await expect(more).toHaveCount(0);
    await expect(moveFocus ? search : last).toBeFocused();
  });
}

test("Community section Retry returns focus after another failure and after recovery", async ({ page }) => {
  let hqAttempts = 0;
  await page.route(/^https?:\/\/[^/]+\/api\//, async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "community-retry-focus" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname.includes("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/users/hq") {
      hqAttempts++;
      if (hqAttempts < 3) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { content: [], number: 0, size: 12, totalElements: 0, totalPages: 0, first: true, last: true } });
    }
    if (pathname === "/api/users/popular-reviewers") return route.fulfill({ json: [] });
    if (pathname === "/api/users/directory") return route.fulfill({ json: { content: [], number: 0, size: 12, totalElements: 0, totalPages: 0, first: true, last: true } });
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto("/uk/community");
  const section = page.locator('[data-community-section="hq"]');
  const retry = section.getByRole("button", { name: /спробувати ще/i });
  await expect(retry).toBeVisible();
  await retry.focus();
  await retry.press("Enter");
  await expect.poll(() => hqAttempts).toBe(2);
  const repeatedRetry = section.getByRole("button", { name: /спробувати ще/i });
  await expect(repeatedRetry).toBeFocused();
  await repeatedRetry.press("Enter");
  await expect.poll(() => hqAttempts).toBe(3);
  const heading = section.getByRole("heading");
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS("outline-style", "solid");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
});

import { expect, test } from "@playwright/test";

const emptyPage = { content: [], number: 0, size: 12, totalPages: 0, totalElements: 0 };

test("a stalled Home feed times out into a retryable state without blocking the page", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  let popularRequests = 0;
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/movies/search" && searchParams.get("sort") === "rating_desc") {
      popularRequests += 1;
      if (popularRequests === 1) {
        await new Promise(resolve => setTimeout(resolve, 30_000));
        return route.abort("timedout");
      }
      return route.fulfill({ json: emptyPage });
    }
    if (pathname === "/api/movies/search") return route.fulfill({ json: emptyPage });
    if (pathname === "/api/stats/watched-films") return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/activity/recent-watched") return route.fulfill({ json: { content: [] } });
    if (pathname.includes("/reviews/") || pathname === "/api/lists/public/popular" || pathname === "/api/journal/articles") {
      return route.fulfill({ json: emptyPage });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto("/uk/home");
  await expect.poll(() => popularRequests).toBe(1);
  const main = page.getByRole("main");
  const retry = page.locator("#home-retry-summary").getByRole("button", { name: "Спробувати ще", exact: true });
  await expect(retry).toBeVisible({ timeout: 17_000 });
  await expect(main).toHaveAttribute("aria-busy", "false");
  await retry.click();
  await expect.poll(() => popularRequests).toBe(2);
  await expect(main).toHaveAttribute("aria-busy", "false");
});

test("guest Home fetches the tablet-only feeds when they become visible", async ({ page }) => {
  const requests = { newest: 0, popular: 0, recentWatched: 0 };
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === "/api/movies/search") {
      if (url.searchParams.get("sort") === "rating_desc") requests.popular++;
      else requests.newest++;
    }
    if (url.pathname === "/api/activity/recent-watched") requests.recentWatched++;
    if (url.pathname === "/api/stats/watched-films") return route.fulfill({ json: { count: 0 } });
    if (url.pathname.includes("popular-reviewers") || url.pathname.startsWith("/api/tags/")) return route.fulfill({ json: [] });
    return route.fulfill({ json: emptyPage });
  });

  const main = page.getByRole("main");
  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto("/uk/home");
  await expect(main).toHaveAttribute("aria-busy", "false");
  expect(requests).toEqual({ newest: 1, popular: 0, recentWatched: 0 });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await expect(main).toHaveAttribute("aria-busy", "false");
  expect(requests).toEqual({ newest: 2, popular: 0, recentWatched: 0 });

  await page.setViewportSize({ width: 900, height: 900 });
  await expect.poll(() => requests).toEqual({ newest: 2, popular: 1, recentWatched: 1 });
  await expect(main).toHaveAttribute("aria-busy", "false");
});

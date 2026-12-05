import { expect, test } from "@playwright/test";
import { createServer, request } from "node:http";
import { once } from "node:events";

const emptyPage = { content: [], number: 0, size: 12, totalPages: 0, totalElements: 0 };

test("a stalled Home feed times out into a retryable state without blocking the page", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  if (!baseURL) throw new Error("Missing frontend base URL");
  const frontendOrigin = new URL(baseURL).origin;
  // Hold a real response open after its headers. WebKit's intercepted requests
  // can wait for Playwright without starting the browser's network timeout.
  let stalledAt = 0;
  const server = createServer((incoming, response) => {
    const url = new URL(incoming.url ?? "/", frontendOrigin);
    if (url.origin !== frontendOrigin) {
      response.writeHead(400).end();
      return;
    }
    if (url.pathname === "/api/movies/search" && url.searchParams.get("sort") === "rating_desc") {
      stalledAt = Date.now();
      response.writeHead(200, { "Content-Type": "application/json" });
      response.flushHeaders();
      return;
    }
    const upstream = request(url, remote => {
      response.writeHead(remote.statusCode ?? 502, remote.headers);
      remote.pipe(response);
    });
    upstream.on("error", () => { response.destroy(); });
    upstream.end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing local timeout test server address");

  try {
    let popularRequests = 0;
    await page.route(url => url.pathname.startsWith("/api/"), async route => {
      const { pathname, searchParams } = new URL(route.request().url());
      if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
      if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
      if (pathname === "/api/movies/search" && searchParams.get("sort") === "rating_desc") {
        popularRequests += 1;
        if (popularRequests === 1) {
          return route.continue();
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

    await page.goto(`http://127.0.0.1:${address.port}/uk/home`);
    await expect.poll(() => popularRequests).toBe(1);
    const main = page.getByRole("main");
    const retry = page.locator("#home-retry-summary").getByRole("button", { name: "Спробувати ще", exact: true });
    await expect(retry).toBeVisible({ timeout: 17_000 });
    expect(stalledAt).toBeGreaterThan(0);
    expect(Date.now() - stalledAt).toBeGreaterThanOrEqual(14_000);
    await expect(main).toHaveAttribute("aria-busy", "false");
    await retry.click();
    await expect.poll(() => popularRequests).toBe(2);
    await expect(main).toHaveAttribute("aria-busy", "false");
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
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

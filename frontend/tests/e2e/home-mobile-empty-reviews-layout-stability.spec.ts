import { expect, test } from "@playwright/test";

const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 10 };

test("mobile guest Home keeps its layout when the newest film feed is empty", async ({ page }) => {
  let releaseNewest!: () => void;
  const gate = new Promise<void>(resolve => { releaseNewest = resolve; });
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/movies/search" && url.searchParams.get("sort") === "newest") {
      await gate;
      return route.fulfill({ json: emptyPage });
    }
    return route.fulfill({ status: 401, json: {} });
  });
  await page.setViewportSize({ width: 412, height: 823 });
  await page.goto("/uk/home", { waitUntil: "domcontentloaded" });
  const newest = page.locator("#home-newest");
  await expect(newest).toHaveAttribute("aria-busy", "true");
  await page.evaluate(() => document.fonts.ready);
  const explainer = page.locator("main > [class*='guestExplainer']");
  const top = (await explainer.boundingBox())!.y;
  releaseNewest();
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  expect((await explainer.boundingBox())!.y).toBeCloseTo(top, 0);
  await expect(newest).toBeVisible();
});

test("mobile guest Home keeps its pitch position when recent reviews resolve empty", async ({ page }) => {
  let releaseRecentReviews!: () => void;
  let recentReviewsRequested = false;
  const recentReviewsGate = new Promise<void>(resolve => { releaseRecentReviews = resolve; });

  await page.route(url => new URL(url).pathname.startsWith("/api/"), async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: { message: "Unauthenticated" } });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "home-empty-reviews-layout" } });
    if (pathname === "/api/reviews/recent") {
      recentReviewsRequested = true;
      await recentReviewsGate;
      return route.fulfill({ json: emptyPage });
    }
    if (["/api/movies/search", "/api/reviews/popular", "/api/lists/public/popular", "/api/activity/recent-watched", "/api/activity/following", "/api/journal/articles"].includes(pathname)) {
      return route.fulfill({ json: emptyPage });
    }
    if (["/api/users/popular-reviewers", "/api/tags/popular"].includes(pathname)) return route.fulfill({ json: [] });
    if (pathname === "/api/stats/watched-films") return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: {} });
  });

  await page.setViewportSize({ width: 412, height: 823 });
  await page.goto("/uk/home");
  await expect.poll(() => recentReviewsRequested).toBe(true);
  await expect(page.locator("#home-guest-reviews")).toHaveAttribute("aria-busy", "true");
  await page.evaluate(() => document.fonts.ready);
  const guestPitch = page.locator("main > [class*='guestPitch']");
  const pitchTopWhileReviewsLoad = (await guestPitch.boundingBox())!.y;

  const recentReviewsResponse = page.waitForResponse(response => new URL(response.url()).pathname === "/api/reviews/recent");
  releaseRecentReviews();
  await recentReviewsResponse;
  await expect.poll(async () => (await guestPitch.boundingBox())?.y).toBeCloseTo(pitchTopWhileReviewsLoad, 0);
  await expect(page.locator("#home-guest-reviews")).toContainText("Оглядів поки немає.");
});

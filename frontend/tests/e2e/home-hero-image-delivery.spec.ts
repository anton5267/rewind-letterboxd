import { expect, test } from "@playwright/test";

const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 };

test("guest Home loads a compact hero image on phone and desktop", async ({ page }) => {
  await page.route(url => new URL(url).pathname.startsWith("/api/"), route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "home-hero-image-test" } });
    if (pathname === "/api/site/config") return route.fulfill({ json: {} });
    if (["/api/movies/search", "/api/reviews/recent", "/api/reviews/popular", "/api/lists/public/popular", "/api/journal/articles", "/api/activity/recent-watched"].includes(pathname)) {
      return route.fulfill({ json: emptyPage });
    }
    if (pathname === "/api/stats/watched-films") return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/uk/home");
  const hero = page.locator("main > [class*='hero']");
  await expect(hero).toBeVisible();
  await expect.poll(() => hero.evaluate(element => getComputedStyle(element).backgroundImage))
    .toContain("home-hero-guest.webp");

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => hero.evaluate(element => getComputedStyle(element, "::before").backgroundImage))
    .toContain("home-hero-guest.webp");

  const image = await page.request.get("/images/home-hero-guest.webp");
  expect(image.ok()).toBe(true);
  expect((await image.body()).byteLength).toBeLessThan(1_000_000);
});

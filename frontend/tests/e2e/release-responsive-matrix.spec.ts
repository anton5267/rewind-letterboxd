import { expect, test } from "@playwright/test";
import { waitForPageContent } from "./helpers";

const routes = [
  "/uk/home",
  "/en/films",
  "/uk/films/35",
  "/uk/search?q=a",
  "/uk/lists/discover",
  "/uk/community",
  "/uk/community/reviewers",
  "/uk/journal",
  "/en/help",
  "/uk/contact",
  "/en/login",
  "/en/register",
  "/en/forgot-password",
  "/uk/route-that-does-not-exist",
];

test("release routes keep landmarks and no horizontal overflow across the viewport matrix", async ({ page, baseURL }) => {
  const hosted = baseURL?.startsWith("https://");
  test.setTimeout(hosted ? 220_000 : 120_000);

  // 720 CSS px approximates the reflow width at 200% browser zoom on a
  // 1440 CSS-pixel desktop; this still does not simulate native device zoom.
  for (const width of [320, 360, 393, 720, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      const pageErrors: string[] = [];
      page.removeAllListeners("pageerror");
      page.on("pageerror", error => pageErrors.push(error.message));

      // Relative navigation keeps the matrix runnable on both local root hosting
      // and the GitHub Pages project base path supplied through E2E_BASE_URL.
      const path = route.replace(/^\/+/, "");
      if (hosted) {
        // A new document can cancel WebKit's pending site-config request.
        // Verify the live response before moving to the next route.
        await Promise.all([
          page.waitForResponse(response => response.ok() && new URL(response.url()).pathname.endsWith("/api/site/config")),
          page.goto(path),
        ]);
      } else {
        await page.goto(path);
      }
      await waitForPageContent(page);
      await expect(page.locator('main[aria-busy="true"], main [aria-busy="true"]')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      const audit = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        main: document.querySelectorAll("main").length,
        h1: document.querySelectorAll("h1").length,
      }));

      expect(audit, `${route} at ${width}px`).toEqual({
        overflow: 0,
        main: 1,
        h1: 1,
      });
      await expect(page.getByRole("banner")).toHaveCount(1);
      const footer = page.locator("footer");
      await expect(footer).toHaveCount(1);
      const mobileFooterHidden = width < 768 && /\/(home|search|login|register|forgot-password)(?:\?|$)|\/films\/\d+$/.test(route);
      if (mobileFooterHidden) await expect(footer).toBeHidden();
      else await expect(footer).toBeVisible();
      if (route === "/uk/route-that-does-not-exist") {
        await expect(page.getByRole("heading", { name: "Ой! Сторінку не знайдено" })).toBeVisible();
        await expect(page.getByRole("link", { name: "На головну" })).toHaveAttribute("href", /\/uk\/home$/);
      }
      if (route === "/uk/community/reviewers" && width <= 720) {
        const header = await page.getByRole("banner").boundingBox();
        const back = await page.locator("main a").first().boundingBox();
        expect(header).not.toBeNull();
        expect(back).not.toBeNull();
        expect(back!.y, `Reviewers toolbar clears the header at ${width}px`).toBeGreaterThanOrEqual(header!.y + header!.height);
      }
      expect(pageErrors, `${route} at ${width}px has page errors`).toEqual([]);
    }
  }
});

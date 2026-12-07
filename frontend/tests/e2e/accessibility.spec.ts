import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { waitForPageContent } from "./helpers";

const publicRoutes = [
  "/uk/home",
  "/en/films",
  "/uk/films/50",
  "/uk/community",
  "/en/community",
  "/uk/people/actor/1",
  "/uk/lists/discover",
  "/uk/journal",
  "/uk/about",
  "/en/help",
  "/uk/contact",
  "/uk/rules",
  "/uk/privacy",
  "/uk/film-data",
  "/uk/delete-account",
  "/en/login",
  "/en/register",
  "/en/forgot-password",
];

test("public screens keep named controls and mobile layout", async ({ page }) => {
  test.setTimeout(180_000);
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });

    for (const route of publicRoutes) {
      await page.goto(route.replace(/^\/+/, ""));
      await waitForPageContent(page);

      const unnamed = await page.locator("a, button, input, textarea, select").evaluateAll(elements => elements
        .filter(element => {
          const style = window.getComputedStyle(element);
          return style.visibility !== "hidden" && style.display !== "none" && element.getBoundingClientRect().width > 0;
        })
        .map(element => {
          const aria = element.getAttribute("aria-label")?.trim();
          const labelledBy = element.getAttribute("aria-labelledby");
          const label = labelledBy ? document.getElementById(labelledBy)?.textContent?.trim() : undefined;
          const parentLabel = element.closest("label")?.textContent?.trim();
          const associatedLabel = "labels" in element
            ? [...((element as HTMLInputElement).labels ?? [])].map(item => item.textContent?.trim()).filter(Boolean).join(" ")
            : undefined;
          const imageAlt = element.querySelector("img[alt]")?.getAttribute("alt")?.trim();
          const text = element.textContent?.trim();
          return aria || label || parentLabel || associatedLabel || imageAlt || text ? null : element.outerHTML.slice(0, 160);
        })
        .filter(Boolean));

      expect(unnamed, `${route} at ${width}px contains unnamed interactive controls`).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${route} at ${width}px overflows horizontally by ${overflow}px`).toBeLessThanOrEqual(1);
    }
  }
});
test("static app sends baseline browser security headers", async ({ page }) => {
  const response = await page.goto("uk/home");
  expect(response).not.toBeNull();
  const headers = response!.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  const metaCsp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(metaCsp).toContain("object-src 'none'");
});

test("primary public routes have keyboard reachable controls", async ({ page }) => {
  for (const route of ["/uk/home", "/uk/films", "/en/help"]) {
    await page.goto(route.replace(/^\/+/, ""));
    await waitForPageContent(page);
    await expect(page.locator('main[aria-busy="true"], main [aria-busy="true"]'), route).toHaveCount(0, { timeout: 15_000 });
    const positiveTabIndexes = await page.locator("[tabindex]").evaluateAll(elements => elements
      .filter(element => Number(element.getAttribute("tabindex")) > 0)
      .map(element => element.outerHTML.slice(0, 120)));
    expect(positiveTabIndexes, `${route} contains a positive tabindex`).toEqual([]);

    const controlCount = await page.locator("a, button, input, textarea, select").count();
    expect(controlCount, `${route} has no keyboard controls`).toBeGreaterThan(0);
    for (let index = 0; index < Math.min(controlCount, 8); index++) {
      await page.keyboard.press("Tab");
      const activeIsControl = await page.evaluate(() => document.activeElement?.matches("a, button, input, textarea, select") ?? false);
      expect(activeIsControl, `${route} tab ${index + 1} did not land on a control`).toBe(true);
    }
  }
});

test("the guest home signup link stays above the mobile dock when reached by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("uk/home/");
  await waitForPageContent(page);
  const start = page.getByRole("link", { name: "Почати", exact: true });
  const dock = page.getByRole("navigation", { name: "Головна навігація", exact: true });
  await expect(start).toHaveAttribute("tabindex", "0");
  await expect(dock).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("aria-busy", "false");
  for (let step = 0; step < 16; step++) {
    if (await start.evaluate(element => element === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(start).toBeFocused();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect.poll(async () => {
    const [linkBox, dockBox] = await Promise.all([start.boundingBox(), dock.boundingBox()]);
    return dockBox!.y - (linkBox!.y + linkBox!.height);
  }).toBeGreaterThanOrEqual(4);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/uk\/register\/?$/);
});

test("the first keyboard shortcut skips navigation and leaves the current URL intact", async ({ page }) => {
  for (const { route, width, label } of [
    { route: "uk/home", width: 393, label: "Перейти до основного вмісту" },
    { route: "en/films?q=arrival", width: 1440, label: "Skip to main content" },
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(route);
    await waitForPageContent(page);
    const url = page.url();
    const skip = page.getByRole("link", { name: label, exact: true });

    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await expect(skip).toHaveAttribute("href", "#main-content");
    await expect(page.locator("#main-content")).toHaveCount(1);
    await page.keyboard.press("Enter");
    const main = page.getByRole("main");
    await expect(main).toBeFocused();
    await expect(page).toHaveURL(url);
    await page.keyboard.press("Tab");
    await expect(main.locator(":focus")).toHaveCount(1);
  }
});

test("public routes expose complete landmarks and image alternatives", async ({ page }) => {
  for (const route of publicRoutes) {
    await page.goto(route.replace(/^\/+/, ""));
    await expect(page.locator("#route-loading-title"), route).toHaveCount(0);
    await expect(page.locator("main h1").first(), route).toBeVisible();
    await expect(page.locator('main[aria-busy="true"], main [aria-busy="true"]'), route).toHaveCount(0, { timeout: 15_000 });
    const audit = await page.evaluate(() => {
      const headings = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")]
        .filter(element => {
          const style = window.getComputedStyle(element);
          const bounds = element.getBoundingClientRect();
          return !element.closest('[aria-hidden="true"], [hidden], [inert]')
            && style.display !== "none" && style.visibility !== "hidden"
            && bounds.width > 0 && bounds.height > 0;
        })
        .map(element => Number(element.tagName.slice(1)));
      const imagesWithoutAlt = [...document.images]
        .filter(image => !image.hasAttribute("alt"))
        .map(image => image.outerHTML.slice(0, 120));
      const invalidLinks = [...document.querySelectorAll("a")]
        .filter(link => !link.getAttribute("href"))
        .map(link => link.outerHTML.slice(0, 120));
      return {
        main: document.querySelectorAll("main").length,
        banner: document.querySelectorAll("header").length,
        footer: document.querySelectorAll("footer").length,
        h1: document.querySelectorAll("h1").length,
        headings,
        imagesWithoutAlt,
        invalidLinks,
      };
    });
    expect(audit.main, `${route} should expose one main landmark`).toBe(1);
    expect(audit.banner, `${route} should expose one header`).toBe(1);
    expect(audit.footer, `${route} should expose one footer`).toBe(1);
    expect(audit.h1, `${route} should expose one h1`).toBe(1);
    expect(audit.imagesWithoutAlt, `${route} has images without alt`).toEqual([]);
    expect(audit.invalidLinks, `${route} has links without href`).toEqual([]);
    expect(audit.headings, `${route} skips a heading level`).toEqual(expect.arrayContaining([1]));
    for (let index = 1; index < audit.headings.length; index++) {
      expect(audit.headings[index] - audit.headings[index - 1], `${route} heading jump`).toBeLessThanOrEqual(1);
    }
  }
});

for (const route of publicRoutes) {
  test(`public routes pass the WCAG 2 A/AA axe audit for ${route}`, async ({ page }) => {
    await page.goto(route.replace(/^\/+/, ""));
    await waitForPageContent(page);
    await expect(page.locator('main[aria-busy="true"], main [aria-busy="true"]'), route).toHaveCount(0, { timeout: 15_000 });
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    expect(results.violations, `${route} has axe violations`).toEqual([]);
  });
}

test("public mobile controls meet WCAG 2.2 minimum target size", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });

  for (const route of publicRoutes) {
    await page.goto(route.replace(/^\/+/, ""));
    await waitForPageContent(page);
    await expect(page.locator('main[aria-busy="true"], main [aria-busy="true"]'), route).toHaveCount(0, { timeout: 15_000 });

    const results = await new AxeBuilder({ page }).withRules(["target-size"]).analyze();
    expect(results.violations, `${route} has mobile controls below the WCAG 2.2 target-size rule`).toEqual([]);
  }
});

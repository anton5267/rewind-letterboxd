import { expect, test } from "@playwright/test";

test("mobile guest home reserves hero CTA space until auth is ready", async ({ page }) => {
  let releaseAuth!: () => void;
  const authGate = new Promise<void>(resolve => { releaseAuth = resolve; });

  await page.route(url => new URL(url).pathname.startsWith("/api/"), async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/api/users/me") {
      await authGate;
      return route.fulfill({ status: 401, json: { message: "Unauthenticated" } });
    }
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "home-layout-stability" } });
    return route.fulfill({ json: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 6 } });
  });

  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/uk/home");
  const hero = page.locator('main > [class*="hero"]');
  await expect(hero.locator("h1")).toBeVisible();
  const cta = hero.locator('a[class*="primary"]');
  await expect(cta).toBeHidden();
  const actions = hero.locator('div[class*="actions"]');
  await expect(actions).toHaveAttribute("aria-hidden", "true");
  await expect(cta).toHaveAttribute("tabindex", "-1");

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(cta).toBeHidden();
  expect(await actions.evaluate(element => getComputedStyle(element).display)).toBe("flex");
  expect(await cta.evaluate(element => getComputedStyle(element).visibility)).toBe("hidden");
  await page.setViewportSize({ width: 320, height: 780 });

  const initialHeight = (await hero.boundingBox())!.height;

  releaseAuth();
  await expect(cta).toBeVisible();
  await expect(actions).toHaveAttribute("aria-hidden", "false");
  await expect(cta).toHaveAttribute("tabindex", "0");

  expect((await hero.boundingBox())!.height).toBe(initialHeight);
});

test("the mobile guest heading keeps its first layout when the web font arrives late", async ({ page }) => {
  let releaseFont!: () => void;
  const fontGate = new Promise<void>(resolve => { releaseFont = resolve; });
  await page.route(url => url.pathname === "/fonts/inter/InterVariable-latin-cyrillic.woff2", async route => {
    await fontGate;
    await route.continue();
  });
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/users/me" || path.startsWith("/api/auth/")) return route.fulfill({ status: 401, json: {} });
    if (path === "/api/site/config") return route.fulfill({ json: { defaultLocale: "uk", siteTimezone: "Europe/London" } });
    return route.fulfill({ json: { content: [], totalElements: 0, totalPages: 0 } });
  });

  await page.setViewportSize({ width: 412, height: 823 });
  const title = page.locator("#home-title");
  const explainer = page.locator("main > [class*='guestExplainer']");
  let initialTop: number;
  try {
    await page.goto("/uk/home", { waitUntil: "domcontentloaded" });
    await expect(title).toBeVisible();
    // Model a wider platform fallback, which wraps the Ukrainian heading to an extra line.
    await title.evaluate(element => {
      const inter = getComputedStyle(element).fontFamily.split(",").find(family => family.includes("Inter"));
      if (inter) element.style.fontFamily = `${inter}, Verdana, sans-serif`;
    });
    await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe("loading");
    initialTop = (await explainer.boundingBox())!.y;
  } finally {
    releaseFont();
  }
  await page.evaluate(() => document.fonts.ready);
  expect((await explainer.boundingBox())!.y).toBeCloseTo(initialTop, 0);
});

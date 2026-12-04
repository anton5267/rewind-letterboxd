import { expect, test } from "@playwright/test";

const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 };

test("guest Home preloads its hero before stylesheets finish loading", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  let releaseStylesheet!: () => void;
  let notifyStylesheetRequest!: () => void;
  const stylesheetGate = new Promise<void>(resolve => { releaseStylesheet = resolve; });
  const stylesheetRequested = new Promise<void>(resolve => { notifyStylesheetRequest = resolve; });
  const cspErrors: string[] = [];
  page.on("console", message => {
    if (/content security policy|refused to execute inline script/i.test(message.text())) cspErrors.push(message.text());
  });
  await page.route("**/uk/home", async route => {
    const response = await route.fetch();
    const html = await response.text();
    await route.fulfill({ response, body: html.replace("</head>", '<link rel="stylesheet" href="/held.css"></head>') });
  });
  await page.route("**/held.css", async route => {
    notifyStylesheetRequest();
    await stylesheetGate;
    await route.fulfill({ contentType: "text/css", body: "" });
  });

  const navigation = page.goto("/uk/home", { waitUntil: "commit" });
  try {
    await expect(page.locator('head script[src$="rewind-lists-hero-preload.js"]')).toHaveCount(0);
    await stylesheetRequested;
    await expect(page.locator('head link[rel="preload"][as="image"]'))
      .toHaveAttribute("href", /home-hero-guest-mobile\.webp$/);
    expect(cspErrors).toEqual([]);
  } finally {
    releaseStylesheet();
    await navigation;
  }
});

test("Films search preloads the matching desktop and mobile hero image", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/uk/films", { waitUntil: "commit" });
  const preload = page.locator('head link[rel="preload"][as="image"]');
  await expect(preload).toHaveAttribute("href", /search-hero-desktop\.webp$/);
  await expect(preload).toHaveAttribute("fetchpriority", "high");
  await expect(preload).not.toHaveAttribute("media", /.+/);
  const desktopHero = await page.request.get("/images/search-hero-desktop.webp");
  expect(desktopHero.ok()).toBe(true);
  expect(desktopHero.headers()["content-type"]).toContain("image/webp");
  expect((await desktopHero.body()).byteLength).toBeLessThan(100_000);

  await page.setViewportSize({ width: 393, height: 852 });
  await page.reload({ waitUntil: "commit" });
  await expect(page.locator('head link[rel="preload"][as="image"]'))
    .toHaveAttribute("href", /search-hero-phone\.webp$/);
  await expect(page.locator('head link[rel="preload"][as="image"]'))
    .toHaveAttribute("media", "(max-width: 767px)");

  const phoneHero = await page.request.get("/images/search-hero-phone.webp");
  expect(phoneHero.ok()).toBe(true);
  expect(phoneHero.headers()["content-type"]).toContain("image/webp");
  expect((await phoneHero.body()).byteLength).toBeLessThan(120_000);
});

test("direct global search preloads its responsive hero before the app starts", async ({ page }) => {
  await page.route(/\/(?:src\/main\.tsx|assets\/index-[^/]+\.js)$/, route => route.abort());
  const preload = page.locator('head link[rel="preload"][as="image"]');

  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/uk/search/?q=Dune&tab=films");
  await expect(preload).toHaveAttribute("href", /search-hero-phone\.webp$/);
  await expect(preload).toHaveAttribute("media", "(max-width: 767px)");
  await expect(preload).toHaveAttribute("fetchpriority", "high");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/search?q=Dune");
  await expect(preload).toHaveAttribute("href", /search-hero-desktop\.webp$/);
  await expect(preload).not.toHaveAttribute("media", /.+/);
  await expect(preload).toHaveAttribute("fetchpriority", "high");
});

test("TMDB detail routes do not preload the catalogue hero", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  const cspErrors: string[] = [];
  page.on("console", message => {
    if (/content security policy|refused to execute inline script/i.test(message.text())) cspErrors.push(message.text());
  });
  await page.route(url => new URL(url).pathname.includes("/api/"), route =>
    route.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
  await page.goto("/uk/films?tmdb=550", { waitUntil: "commit" });

  await expect(page.locator('head link[rel="preload"][as="image"]')).toHaveCount(0);
  expect(cspErrors).toEqual([]);
});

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
    .toContain("home-hero-guest-mobile.webp");
  await expect(page.locator('link[rel="preload"][as="image"]'))
    .toHaveAttribute("href", /home-hero-guest-mobile\.webp$/);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => hero.evaluate(element => getComputedStyle(element, "::before").backgroundImage))
    .toContain("home-hero-guest.webp");
  await page.reload();
  await expect(page.locator('link[rel="preload"][as="image"]'))
    .toHaveAttribute("href", /home-hero-guest\.webp$/);

  const [desktopImage, mobileImage] = await Promise.all([
    page.request.get("/images/home-hero-guest.webp"),
    page.request.get("/images/home-hero-guest-mobile.webp"),
  ]);
  expect(desktopImage.ok()).toBe(true);
  expect(mobileImage.ok()).toBe(true);
  expect((await desktopImage.body()).byteLength).toBeLessThan(1_000_000);
  expect((await mobileImage.body()).byteLength).toBeLessThan(120_000);
});

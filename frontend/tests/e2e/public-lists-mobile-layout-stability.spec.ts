import { expect, test, type Page, type Route } from "@playwright/test";

const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 6 };

test("desktop footer logo keeps its intrinsic aspect ratio", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/en/lists/discover");
  const logo = page.locator('footer img[alt="REWIND"]');
  await expect(logo).toBeVisible();
  const aspect = await logo.evaluate(image => {
    const rect = image.getBoundingClientRect();
    return { rendered: rect.width / rect.height, natural: image.naturalWidth / image.naturalHeight };
  });
  expect(Math.abs(aspect.rendered - aspect.natural)).toBeLessThan(0.02);
});

async function mockDelayedEmptyLanding(page: Page) {
  const delays = new Map([
    ["/api/lists/public/featured", 250],
    ["/api/lists/public/popular", 500],
    ["/api/lists/public/recently-liked", 750],
    ["/api/lists/public/team", 1000],
    ["/api/tags/popular", 1250],
  ]);

  await page.addInitScript(() => {
    const shifts: { value: number; sources: { node: string | null; className: string | null; text: string | null }[] }[] = [];
    Object.defineProperty(window, "__rewindLayoutShifts", { value: shifts, configurable: true });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries() as (PerformanceEntry & { hadRecentInput?: boolean; value?: number; sources?: { node?: Element; currentRect?: DOMRectReadOnly }[] })[]) {
        if (!entry.hadRecentInput) shifts.push({
          value: entry.value ?? 0,
          sources: (entry.sources ?? []).map(source => ({
            node: source.node?.tagName ?? null,
            className: typeof source.node?.className === "string" ? source.node.className : null,
            text: source.node?.textContent?.trim().slice(0, 60) ?? null,
          })),
        });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });

  await page.route(url => url.pathname.startsWith("/api/"), async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    const delay = delays.get(pathname);
    if (delay != null) {
      await new Promise(resolve => setTimeout(resolve, delay));
      return route.fulfill({ json: pathname === "/api/tags/popular" ? [] : emptyPage });
    }
    return route.fulfill({ json: [] });
  });
}

test("mobile empty Lists landing keeps cumulative layout shift below 0.1 while feeds resolve", async ({ page }) => {
  await mockDelayedEmptyLanding(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: 200_000,
    uploadThroughput: 90_000,
    connectionType: "cellular4g",
  });

  await page.goto("/uk/lists/discover");
  const heroPreload = page.locator('head link[rel="preload"][as="image"][href$="search-hero-phone.webp"]');
  await expect(heroPreload).toHaveAttribute("fetchpriority", "high");
  await expect(heroPreload).toHaveAttribute("media", "(max-width: 767px)");
  await expect(page.getByRole("heading", { name: "Добірки", exact: true })).toBeVisible();
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await page.waitForTimeout(500);

  const shifts = await page.evaluate(() => (window as Window & { __rewindLayoutShifts: { value: number }[] }).__rewindLayoutShifts);
  expect(shifts.reduce((total, shift) => total + shift.value, 0), JSON.stringify(shifts)).toBeLessThan(0.1);
  await expect(page.getByText("Публічних списків поки немає.", { exact: true })).toBeVisible();

  const taggedPreloadCheck = await page.evaluate(async () => {
    history.replaceState(null, "", "/uk/lists/discover?feed=recent&tag=drama");
    document.querySelectorAll('link[rel="preload"][as="image"]').forEach(link => link.remove());
    performance.clearResourceTimings();
    const script = document.createElement("script");
    script.textContent = document.querySelector<HTMLScriptElement>("#rewind-hero-preload")?.textContent ?? "";
    document.head.append(script);
    return {
      imagePreloads: document.querySelectorAll('link[rel="preload"][as="image"]').length,
      heroRequested: performance.getEntriesByType("resource").some(entry => entry.name.endsWith("search-hero-phone.webp")),
    };
  });
  expect(taggedPreloadCheck).toEqual({ imagePreloads: 0, heroRequested: false });
});

test("landing shows ready feeds and retryable failures while another feed is still pending", async ({ page }) => {
  await page.route(url => url.pathname.startsWith("/api/"), async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/tags/popular") return route.fulfill({ json: [] });
    if (pathname === "/api/lists/public/featured") return route.fulfill({ json: {
      content: [{
        id: 993001,
        name: "Ready featured list",
        description: "Already available.",
        ownerId: 993002,
        ownerUsername: "ready-curator",
        tags: [],
        likeCount: 1,
        itemCount: 1,
        previewMovies: [],
      }],
      totalPages: 1,
      totalElements: 1,
      number: 0,
      size: 6,
    } });
    if (pathname === "/api/lists/public/popular") return route.abort("failed");
    if (pathname === "/api/lists/public/recently-liked") return route.fulfill({ json: emptyPage });
    if (pathname === "/api/lists/public/team") {
      await new Promise(resolve => setTimeout(resolve, 15_000));
      return route.fulfill({ json: emptyPage });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/lists/discover");
  const main = page.getByRole("main");
  const sections = main.locator('section[class*="landingSections"] > section[class*="landingSection"]');
  const featured = sections.filter({ has: page.getByRole("heading", { name: "Featured lists" }) });
  const popular = sections.filter({ has: page.getByRole("heading", { name: "Popular now" }) });
  const crew = sections.filter({ has: page.getByRole("heading", { name: "Crew lists" }) });

  await expect(featured.getByRole("link", { name: "Ready featured list", exact: true }).first()).toBeVisible();
  await expect(popular.getByRole("alert")).toBeVisible();
  await expect(crew.getByRole("alert")).toBeVisible({ timeout: 12_000 });
  await expect(main).toHaveAttribute("aria-busy", "false");
});

test("a later feed error waits for the earlier row to resolve", async ({ page }) => {
  let releaseFeatured!: () => void;
  const featuredGate = new Promise<void>(resolve => { releaseFeatured = resolve; });
  let popularRequests = 0;
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me" || pathname.startsWith("/api/auth/")) return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/lists/public/featured") await featuredGate;
    if (pathname === "/api/lists/public/popular" && ++popularRequests === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: pathname === "/api/tags/popular" ? [] : emptyPage });
  });
  await page.setViewportSize({ width: 412, height: 823 });
  const failed = page.waitForResponse(response => response.url().includes("/api/lists/public/popular?") && response.status() === 503);
  try {
    await page.goto("/uk/lists/discover");
    await failed;
    const featured = page.locator('section[aria-labelledby="landing-featured-heading"]');
    const popular = page.locator('section[aria-labelledby="landing-popular-heading"]');
    await expect(featured).toHaveAttribute("aria-busy", "true");
    await expect(popular).toBeHidden();
    const top = (await featured.boundingBox())!.y;
    releaseFeatured();
    const retry = popular.getByRole("alert").getByRole("button");
    await expect(retry).toBeVisible();
    expect((await popular.boundingBox())!.y).toBeCloseTo(top, 0);
    await retry.press("Enter");
    await expect.poll(() => popularRequests).toBe(2);
    await expect(page.getByText("Публічних списків поки немає.", { exact: true })).toBeVisible();
  } finally {
    releaseFeatured();
  }
});

test("landing recovers from a stalled popular-tags request and exposes a retry", async ({ page }) => {
  let tagRequests = 0;
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/tags/popular") {
      tagRequests += 1;
      if (tagRequests === 1) {
        await new Promise(resolve => setTimeout(resolve, 15_000));
        return route.abort("timedout");
      }
      return route.fulfill({ json: [] });
    }
    return route.fulfill({ json: emptyPage });
  });

  await page.goto("/en/lists/discover");
  const main = page.getByRole("main");
  const tags = page.getByRole("region", { name: "Popular tags" });
  await expect(tags.getByRole("alert")).toBeVisible({ timeout: 10_000 });
  await expect(main).toHaveAttribute("aria-busy", "false");
  await tags.getByRole("button", { name: "Retry", exact: true }).click();
  await expect.poll(() => tagRequests).toBe(2);
  await expect(main).toHaveAttribute("aria-busy", "false");
});

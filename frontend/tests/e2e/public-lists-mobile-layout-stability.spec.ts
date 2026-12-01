import { expect, test, type Page, type Route } from "@playwright/test";

const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 6 };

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
  const heroPreload = page.locator('head link[rel="preload"][as="image"][href$="search-hero-phone.jpg"]');
  await expect(heroPreload).toHaveAttribute("fetchpriority", "high");
  await expect(heroPreload).toHaveAttribute("media", "(max-width: 767px)");
  await expect(page.getByRole("heading", { name: "Добірки", exact: true })).toBeVisible();
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await page.waitForTimeout(500);

  const shifts = await page.evaluate(() => (window as Window & { __rewindLayoutShifts: { value: number }[] }).__rewindLayoutShifts);
  expect(shifts.reduce((total, shift) => total + shift.value, 0), JSON.stringify(shifts)).toBeLessThan(0.1);
  await expect(page.getByText("Публічних списків поки немає.", { exact: true })).toBeVisible();
});

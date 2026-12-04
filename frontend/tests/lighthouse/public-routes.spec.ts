import { expect, test, type Request } from "@playwright/test";

const routes = [
  { path: "/uk/home", label: "guest home" },
  { path: "/uk/films", label: "film catalogue" },
  { path: "/uk/lists/discover", label: "public lists" },
];

test("the built catalogue starts loading its route bundle before the app", async ({ page, baseURL }) => {
  const root = `${baseURL!.replace(/\/$/, "")}/`;
  const entryScript = /\/assets\/index-[^/]+\.js$/;
  await page.route(entryScript, route => route.abort());
  const moduleHint = page.locator('head link[rel="modulepreload"][href*="/assets/Search-"]');
  const stylesheetHint = page.locator('head link[rel="preload"][as="style"][href*="/assets/Search-"]');
  const scriptResponse = page.waitForResponse(response => /\/assets\/Search-[^/]+\.js$/.test(response.url()), { timeout: 8000 });
  const stylesheetResponse = page.waitForResponse(response => /\/assets\/Search-[^/]+\.css$/.test(response.url()), { timeout: 8000 });
  const [script, stylesheet] = await Promise.all([scriptResponse, stylesheetResponse, page.goto(new URL("uk/films/", root).href)]);
  expect(script.ok()).toBe(true);
  expect(stylesheet.ok()).toBe(true);
  await expect(moduleHint).toHaveAttribute("crossorigin", "anonymous");
  await expect(stylesheetHint).toHaveCount(1);

  for (const route of ["uk/films/?q=Dune&tmdb=550", "en/search/?q=Dune", "en/home/"]) {
    await page.goto(new URL(route, root).href);
    await expect(moduleHint).toHaveCount(0);
    await expect(stylesheetHint).toHaveCount(0);
  }

  await page.unroute(entryScript);
  await page.route(/\/api\//, route => route.fulfill({ status: 401, json: {} }));
  const stylesheetRequests: string[] = [];
  page.on("request", request => {
    if (/\/assets\/Search-[^/]+\.css$/.test(request.url())) stylesheetRequests.push(request.url());
  });
  await page.goto(new URL("uk/films/", root).href);
  await expect(page.getByRole("main").getByRole("heading", { name: "Фільми", exact: true })).toBeVisible();
  expect(stylesheetRequests).toHaveLength(1);
});

for (const route of routes) {
  test(`${route.label} loads its public page and API configuration`, async ({ page }) => {
    test.setTimeout(60_000);
    const unexpectedWrites: string[] = [];
    page.on("request", request => {
      if (
        request.url().includes("/functions/v1/rewind-api/")
        && !["GET", "HEAD", "OPTIONS"].includes(request.method())
      ) {
        unexpectedWrites.push(`${request.method()} ${request.url()}`);
      }
    });

    const isConfigRead = (request: Request) =>
      request.method() === "GET" && new URL(request.url()).pathname.endsWith("/api/site/config");
    const usesPreferredRegion = (request: Request) => new URL(request.url()).searchParams.has("forceFunctionRegion");
    const pageErrors: string[] = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    const configResponse = Promise.race([
      page.waitForResponse(response => isConfigRead(response.request())
        && (response.status() < 500 || !usesPreferredRegion(response.request())), { timeout: 25_000 }).catch(error => {
        if (error.name !== "TimeoutError") throw error;
        const detail = pageErrors.length ? ` Browser errors: ${pageErrors.join("; ")}` : "";
        throw new Error(`No response to GET /api/site/config on ${route.path}.${detail}`);
      }),
      page.waitForEvent("requestfailed", {
        predicate: request => isConfigRead(request) && !usesPreferredRegion(request),
        timeout: 0,
      }).then(request => {
        throw new Error(`GET /api/site/config failed on ${route.path}: ${request.failure()?.errorText ?? "unknown browser error"}`);
      }),
    ]);
    const [, response] = await Promise.all([
      page.goto(route.path, { waitUntil: "domcontentloaded" }),
      configResponse,
    ]);
    expect(response.status(), "public site configuration should be available").toBe(200);
    expect(response.headers()["content-type"] ?? "", "site configuration should be JSON, not the SPA fallback").toMatch(/application\/json/i);

    const main = page.getByRole("main");
    await expect(main).toBeVisible();
    await expect(main.locator("h1")).toHaveText(/\S/);
    await expect(main).toHaveAttribute("aria-busy", "false");
    await expect(main).not.toContainText(/Перезавантажте сторінку та спробуйте ще раз|Reload the page and try again/i);
    expect(unexpectedWrites, "public route audits must not write production data").toEqual([]);
  });
}

for (const failure of ["network error", "HTTP 503"] as const) {
  test(`public configuration falls back to automatic routing after a regional ${failure}`, async ({ page }) => {
    const configRegions: (string | null)[] = [];
    await page.route(/\/functions\/v1\/rewind-api\/api\//, async route => {
      const url = new URL(route.request().url());
      if (!url.pathname.endsWith("/site/config")) return route.fulfill({ json: [] });
      const region = url.searchParams.get("forceFunctionRegion");
      configRegions.push(region);
      if (region) {
        return failure === "network error"
          ? route.abort("connectionreset")
          : route.fulfill({ status: 503, json: { message: "Regional service unavailable" } });
      }
      return route.fulfill({ json: { defaultLocale: "uk", siteTimezone: "Europe/London" } });
    });

    await page.goto("/uk/about");
    await expect(page.locator("html")).toHaveAttribute("data-site-timezone", "Europe/London");
    expect(configRegions).toEqual(["eu-central-1", null]);
  });
}

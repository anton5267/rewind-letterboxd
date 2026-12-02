import { expect, test, type Request } from "@playwright/test";

const routes = [
  { path: "/uk/home", label: "guest home" },
  { path: "/uk/films", label: "film catalogue" },
  { path: "/uk/lists/discover", label: "public lists" },
];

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
    const pageErrors: string[] = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    const configResponse = Promise.race([
      page.waitForResponse(response => isConfigRead(response.request()), { timeout: 25_000 }).catch(error => {
        if (error.name !== "TimeoutError") throw error;
        const detail = pageErrors.length ? ` Browser errors: ${pageErrors.join("; ")}` : "";
        throw new Error(`No response to GET /api/site/config on ${route.path}.${detail}`);
      }),
      page.waitForEvent("requestfailed", { predicate: isConfigRead, timeout: 0 }).then(request => {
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

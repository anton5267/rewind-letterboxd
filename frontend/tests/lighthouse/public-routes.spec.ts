import { expect, test } from "@playwright/test";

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

    const configResponse = page.waitForResponse(response => {
      try {
        return new URL(response.url()).pathname.endsWith("/api/site/config");
      } catch {
        return false;
      }
    });

    await page.goto(`${process.env.E2E_BASE_URL ?? "http://127.0.0.1:5174"}${route.path}`);

    const response = await configResponse;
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

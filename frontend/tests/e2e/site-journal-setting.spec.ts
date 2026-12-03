import { expect, test } from "@playwright/test";

test("disabled journal hides navigation and redirects direct localized article URLs", async ({ page }) => {
  await page.route("**/api/**", route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.startsWith("/src/api/")) return route.continue();
    return pathname.endsWith("/api/site/config")
      ? route.fulfill({ json: { defaultLocale: "uk", journalEnabled: false } })
      : route.abort();
  });

  await page.goto("/en/journal/a-story");

  await expect(page).toHaveURL(/\/en\/home$/);
  await expect(page.locator("header").getByRole("link", { name: "Journal" })).toHaveCount(0);
  await expect(page.locator('footer a[href="/en/journal"]')).toHaveCount(0);
});

test("enabled journal keeps its localized route and navigation", async ({ page }) => {
  await page.route("**/api/**", route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.startsWith("/src/api/")) return route.continue();
    return pathname.endsWith("/api/site/config")
      ? route.fulfill({ json: { defaultLocale: "uk", journalEnabled: true } })
      : route.abort();
  });

  await page.goto("/uk/journal");

  await expect(page).toHaveURL(/\/uk\/journal$/);
  await expect(page.locator("header").getByRole("link", { name: "Журнал" })).toHaveCount(1);
  await expect(page.locator('footer a[href="/uk/journal"]')).toBeVisible();
});

test("disabled journal is omitted from home and global search", async ({ page }) => {
  await page.route("**/api/**", route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.startsWith("/src/api/")) return route.continue();
    return pathname.endsWith("/api/site/config")
      ? route.fulfill({ json: { defaultLocale: "uk", journalEnabled: false } })
      : route.abort();
  });

  await page.goto("/uk/home");
  await expect(page.locator("#home-journal")).toHaveCount(0);
  await page.goto("/uk/search?q=movie");
  await expect(page.getByRole("tab", { name: "Журнал" })).toHaveCount(0);
  await expect(page.locator("select option[value='journal']")).toHaveCount(0);
});

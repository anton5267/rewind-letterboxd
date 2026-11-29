import { expect, test } from "@playwright/test";

test("legacy entry routes use the public default locale and preserve query and hash", async ({ page }) => {
  await page.route("**/api/site/config", route => route.fulfill({ json: { defaultLocale: "en" } }));

  await page.goto("/?source=invite#featured");

  await expect(page).toHaveURL(/\/en\/home\?source=invite#featured$/);
});

test("legacy entry routes fall back to Ukrainian when the site config cannot be loaded", async ({ page }) => {
  await page.route("**/api/site/config", route => route.abort());

  await page.goto("/films?genre=drama");

  await expect(page).toHaveURL(/\/uk\/films\?genre=drama$/);
});

test("explicit localized routes remain unchanged", async ({ page }) => {
  await page.route("**/api/site/config", route => route.fulfill({ json: { defaultLocale: "uk" } }));

  await page.goto("/en/home");

  await expect(page).toHaveURL(/\/en\/home$/);
});

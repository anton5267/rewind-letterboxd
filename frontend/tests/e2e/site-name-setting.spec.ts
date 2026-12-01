import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

const admin = { id: 900010, username: "owner", role: "ADMIN", displayName: "Site Owner", email: "owner@example.invalid", avatarUrl: null, isActive: true, isHq: false };

test("the existing Rewind site name keeps the established REWIND title suffix", async ({ page }) => {
  await page.route("**/api/site/config", route => route.fulfill({ json: { defaultLocale: "uk", journalEnabled: true, maintenanceMode: false, siteName: "Rewind" } }));
  await page.goto("/en/about");
  await expect(page).toHaveTitle(/\| REWIND$/);
});

test("site name changes the browser title immediately after an admin saves it", async ({ page }) => {
  await installHostedAuthFixture(page.context());
  await seedHostedAuthSession(page.context());
  let siteName = "REWIND";
  await page.route("**/api/site/config", route => route.fulfill({ json: { defaultLocale: "uk", journalEnabled: true, maintenanceMode: false, siteName } }));
  await page.route("**/api/users/me", route => route.fulfill({ json: admin }));
  await page.route("**/api/admin/dashboard", route => route.fulfill({ json: { users: 1, activeUsers: 1, hqUsers: 0, movies: 0, reviews: 0, hiddenReviews: 0 } }));
  await page.route("**/api/admin/settings", route => route.fulfill({ json: [
    { key: "default_locale", value: "uk", updatedBy: null, updatedAt: "2026-11-29T00:00:00Z" },
    { key: "journal_enabled", value: "true", updatedBy: null, updatedAt: "2026-11-29T00:00:00Z" },
    { key: "maintenance_mode", value: "false", updatedBy: null, updatedAt: "2026-11-29T00:00:00Z" },
    { key: "site_name", value: "REWIND", updatedBy: null, updatedAt: "2026-11-29T00:00:00Z" },
  ] }));
  await page.route("**/api/admin/settings/site_name", async route => {
    siteName = route.request().postDataJSON().value;
    await route.fulfill({ json: { key: "site_name", value: siteName, updatedBy: admin.id, updatedAt: "2026-11-29T00:01:00Z" } });
  });

  await page.goto("/en/admin?view=settings");
  await expect(page).toHaveTitle("Admin dashboard | REWIND");
  const settingRow = page.locator("li").filter({ hasText: "Site name" });
  await settingRow.locator("input").fill("Cinema Club");
  await settingRow.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveTitle("Admin dashboard | Cinema Club");
});

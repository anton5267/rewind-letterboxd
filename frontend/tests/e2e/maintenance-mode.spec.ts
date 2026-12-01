import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

const admin = { id: 900010, username: "owner", role: "ADMIN", displayName: "Site Owner", email: "owner@example.invalid", avatarUrl: null, isActive: true, isHq: false };
const member = { id: 900011, username: "member", role: "USER", displayName: "Member", email: "member@example.invalid", avatarUrl: null, isActive: true, isHq: false };

async function enableMaintenance(page: import("@playwright/test").Page) {
  await page.route("**/api/site/config", route => route.fulfill({ json: { defaultLocale: "en", journalEnabled: true, maintenanceMode: true } }));
}

test("maintenance shows a localized notice while login recovery stays available", async ({ page }) => {
  await enableMaintenance(page);
  await page.goto("/en/home");
  await expect(page.getByRole("heading", { name: "We’ll be right back" })).toBeVisible();
  await expect(page.locator("header")).toHaveCount(0);
  await page.getByRole("link", { name: "Administrator sign in" }).click();
  await expect(page).toHaveURL(/\/en\/login$/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("Ukrainian maintenance blocks registration but leaves account recovery routes available", async ({ page }) => {
  await enableMaintenance(page);

  for (const route of ["login/", "forgot-password", "reset-password/", "email-action"]) {
    await page.goto(`/uk/${route}`);
    await expect(page.locator("#maintenance-title")).toHaveCount(0);
  }
  await page.goto("/uk/register");
  await expect(page.getByRole("heading", { name: "Ми скоро повернемось" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Вхід адміністратора" })).toBeVisible();
});

test("signed-in members remain on the maintenance page", async ({ page }) => {
  await installHostedAuthFixture(page.context());
  await seedHostedAuthSession(page.context());
  await enableMaintenance(page);
  await page.route("**/api/users/me", route => route.fulfill({ json: member }));

  await page.goto("/en/films");

  await expect(page.getByRole("heading", { name: "We’ll be right back" })).toBeVisible();
});

test("administrators can access Admin Settings to turn maintenance off", async ({ page }) => {
  await installHostedAuthFixture(page.context());
  await seedHostedAuthSession(page.context());
  let maintenanceMode = true;
  let configReads = 0;
  await page.route("**/api/site/config", route => {
    configReads += 1;
    return route.fulfill({ json: { defaultLocale: "en", journalEnabled: true, maintenanceMode } });
  });
  await page.route("**/api/users/me", route => route.fulfill({ json: admin }));
  await page.route("**/api/admin/dashboard", route => route.fulfill({ json: { users: 1, activeUsers: 1, hqUsers: 0, movies: 0, reviews: 0, hiddenReviews: 0 } }));
  await page.route("**/api/admin/settings", route => route.fulfill({ json: [
    { key: "default_locale", value: "uk", updatedBy: null, updatedAt: "2026-11-29T00:00:00Z" },
    { key: "journal_enabled", value: "true", updatedBy: null, updatedAt: "2026-11-29T00:00:00Z" },
    { key: "maintenance_mode", value: "true", updatedBy: null, updatedAt: "2026-11-29T00:00:00Z" },
    { key: "site_name", value: "REWIND", updatedBy: null, updatedAt: "2026-11-29T00:00:00Z" },
  ] }));
  await page.route("**/api/admin/settings/maintenance_mode", async route => {
    maintenanceMode = false;
    await route.fulfill({ json: { key: "maintenance_mode", value: "false", updatedBy: admin.id, updatedAt: "2026-11-29T00:01:00Z" } });
  });

  await page.goto("/en/admin?view=settings");

  await expect(page).toHaveURL(/\/en\/admin\?view=settings$/);
  await expect(page.getByRole("heading", { name: "General Settings" })).toBeVisible();
  const settingRow = page.locator("li").filter({ hasText: "Maintenance mode" });
  const toggle = settingRow.getByRole("checkbox", { name: "Maintenance mode" });
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await settingRow.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => configReads).toBeGreaterThan(1);
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.locator("#maintenance-title")).toHaveCount(0);
  await expect(page.locator("header").first()).toBeVisible();
});

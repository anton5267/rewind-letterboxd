import { expect, test } from "@playwright/test";
import { appApiPath, hostedAuthStorageKey } from "./fixtures/hosted-auth";

const storageKey = hostedAuthStorageKey();

async function installRejectedProfileSession(page: import("@playwright/test").Page) {
  await page.addInitScript(({ key }) => {
    const now = Math.floor(Date.now() / 1000);
    localStorage.setItem(key, JSON.stringify({
      access_token: "malformed-access-token",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: now + 3600,
      refresh_token: "fixture-revoked-refresh-token",
      user: {
        id: "b1f5872a-148b-4878-8581-06b809b2992f",
        aud: "authenticated",
        role: "authenticated",
        email: "fixture@example.invalid",
        app_metadata: { provider: "email", providers: ["email"] },
        user_metadata: { username: "fixture-member", language: "uk" },
        created_at: new Date().toISOString(),
      },
    }));
  }, { key: storageKey });
}

test("clears a rejected hosted-auth session when token refresh is permanently rejected", async ({ page }) => {
  await installRejectedProfileSession(page);

  let profileRequests = 0;
  let refreshRequests = 0;
  await page.route(url => appApiPath(url.pathname) === "/api/users/me", async route => {
    profileRequests += 1;
    await route.fulfill({ status: 401, json: { message: "Authentication required" } });
  });
  await page.route("**/auth/v1/token**", async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("grant_type") !== "refresh_token") return route.continue();
    refreshRequests += 1;
    await route.fulfill({
      status: 400,
      json: { code: "refresh_token_not_found", message: "Invalid Refresh Token" },
    });
  });

  await page.goto("/uk/home");
  await expect.poll(() => profileRequests).toBeGreaterThan(0);
  await expect.poll(() => refreshRequests).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), storageKey)).toBeNull();
});

test("preserves the local session when token refresh fails temporarily", async ({ page }) => {
  const start = new Date();
  await page.clock.install({ time: start });
  await installRejectedProfileSession(page);
  let refreshRequests = 0;
  await page.route(url => appApiPath(url.pathname) === "/api/users/me", route =>
    route.fulfill({ status: 401, json: { message: "Authentication required" } }));
  await page.route("**/auth/v1/token**", async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("grant_type") !== "refresh_token") return route.continue();
    refreshRequests += 1;
    // Let the SDK finish this attempt without waiting through its refresh retry window.
    await page.clock.setSystemTime(new Date(start.getTime() + 60_000));
    await route.abort("failed");
  });

  await page.goto("/uk/profile");
  await expect(page).toHaveURL(/\/uk\/login\/?$/);
  expect(refreshRequests).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), storageKey)).toContain("fixture-revoked-refresh-token");
});

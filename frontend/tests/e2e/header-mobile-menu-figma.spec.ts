import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { installHostedAuthFixture, seedHostedAuthSession, signInHostedFixture } from "./fixtures/hosted-auth";

for (const language of ["uk", "en"] as const) {
  for (const authenticated of [false, true]) {
    test(`mobile More menu matches Figma for ${authenticated ? "admin" : "guest"} in ${language}`, async ({ context, page }) => {
      await installHostedAuthFixture(context);
      let authenticatedSession = false;
      await context.route("**/api/users/me", route => {
        return authenticatedSession
          ? route.fulfill({ json: { id: 7, username: "figma-admin", role: "ADMIN" } })
          : route.fulfill({ status: 401, json: {} });
      });
      await context.route("**/api/auth/login", route => {
        authenticatedSession = true;
        return route.fulfill({ status: 200, json: {} });
      });
      await context.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "fixture-csrf-token" } }));
      await context.route("**/auth/v1/token**", route => {
        authenticatedSession = true;
        return route.fallback();
      });
      await context.route("**/unread-count", route => route.fulfill({ json: { count: 0 } }));

      await page.setViewportSize({ width: 393, height: 852 });
      if (authenticated) await signInHostedFixture(page, language);
      await page.goto(`/${language}/journal`);
      const menuButton = page.getByRole("banner").getByRole("button", { name: language === "uk" ? "Меню" : "Menu" });
      expect(await menuButton.boundingBox()).toMatchObject({ x: 333, y: 10, width: 44, height: 44 });
      expect(await menuButton.evaluate(element => {
        const ring = getComputedStyle(element, "::before");
        return { width: ring.width, height: ring.height };
      })).toEqual({ width: "40px", height: "40px" });
      await menuButton.click();

      const menu = page.locator("#mobile-more-menu");
      await expect(menu).toBeVisible();
      const box = await menu.boundingBox();
      expect(box).toMatchObject({ x: 12, y: 74, width: 369 });
      expect(await menu.evaluate(element => getComputedStyle(element).borderRadius)).toBe("20px");
      await expect(menu.locator("a")).toHaveCount(authenticated ? 7 : 6);
      await expect(menu.locator("button")).toHaveCount(authenticated ? 1 : 0);
      await expect(menu.locator(`a[href="/${language}/admin"]`)).toHaveCount(authenticated ? 1 : 0);
      const mobileNavigation = page.getByRole("navigation", { name: language === "uk" ? "Головна навігація" : "Main navigation" }).last();
      expect(await mobileNavigation.boundingBox()).toMatchObject({ x: 0, y: 760, width: 393, height: 92 });
      const captureDirectory = resolve(process.cwd(), "../artifacts/visual-audit-20261125/header-menus");
      mkdirSync(captureDirectory, { recursive: true });
      await page.screenshot({ path: resolve(captureDirectory, `mobile-menu-${language}-${authenticated ? "admin" : "guest"}.png`) });
    });
  }
}

test("desktop Account closes and restores focus when a link selects the current page", async ({ context, page }) => {
  await installHostedAuthFixture(context);
  await context.route(url => url.pathname.startsWith("/api/"), route => route.fulfill({ status: 401, json: {} }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/login");
  const account = page.getByRole("banner").getByRole("button", { name: "Account", exact: true });
  await account.focus();
  await page.keyboard.press("Enter");
  const menu = page.locator("#desktop-account-links");
  await menu.locator('a[href="/en/login"]').focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/en/login");
  await expect(menu).toHaveCount(0);
  await expect(account).toBeFocused();
});

const accountEntryJourneys = [
  { width: 1440, source: "/en/lists/public/985000?from=discovery#public-list-heading", entry: "Account" },
  { width: 393, source: "/en/journal?category=News", entry: "Menu" },
  { width: 393, source: "/en/films?q=Send+Help", entry: "Profile" },
] as const;

for (const { width, source, entry } of accountEntryJourneys) {
  test(`signing in from ${entry} opens its intended page`, async ({ context, page }) => {
    await installHostedAuthFixture(context);
    const member = {
      id: 7, username: "header-member", displayName: "Header Member", role: "USER",
      stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
      lists: [], recentRatings: [], recentReviews: [],
    };
    await context.route(url => url.pathname.startsWith("/api/"), route => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      if (pathname === "/api/users/me") return request.headers().authorization
        ? route.fulfill({ json: member })
        : route.fulfill({ status: 401, json: {} });
      if (pathname === "/api/profile/me") return route.fulfill({ json: member });
      if (pathname === "/api/lists/public/985000") return route.fulfill({ json: {
        id: 985000, name: "Header sign-in list", description: "", ownerId: 8, ownerUsername: "list-owner",
        tags: [], movies: [], likeCount: 0,
      } });
      if (pathname.endsWith("/like-status")) return route.fulfill({ json: { liked: false, likes: 0 } });
      if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
      if (["/api/genres", "/api/journal/articles/archive", "/api/profile/me/social-links"].includes(pathname)) {
        return route.fulfill({ json: [] });
      }
      return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0 } });
    });

    await page.setViewportSize({ width, height: 852 });
    await page.goto(source);
    const header = page.getByRole("banner");
    if (entry === "Profile") {
      await header.getByRole("link", { name: "Profile", exact: true }).click();
      await page.getByRole("main").getByRole("link", { name: "Log In", exact: true }).click();
    } else {
      await header.getByRole("button", { name: entry, exact: true }).click();
      const menu = page.locator(entry === "Menu" ? "#mobile-more-menu" : "#desktop-account-links");
      await menu.getByRole("link", { name: "Log in", exact: true }).click();
    }

    await expect(page).toHaveURL("/en/login");
    await page.getByLabel("Email", { exact: true }).fill("fixture@example.invalid");
    await page.getByLabel("Password", { exact: true }).fill("fixture-password-only");
    await page.getByRole("main").getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(entry === "Profile" ? "/en/profile" : source);
  });
}

for (const width of [393, 1440]) test(`navigation locks sign-out while pending and allows retry after failure at ${width}px`, async ({ context, page }) => {
  await installHostedAuthFixture(context);
  await seedHostedAuthSession(context);
  const member = { id: 7, username: "header-member", role: "USER" };
  await context.route("**/api/users/me", route => route.fulfill({ json: member }));
  await context.route("**/unread-count", route => route.fulfill({ json: { count: 0 } }));
  let releaseLogout!: () => void;
  const logoutGate = new Promise<void>(resolve => { releaseLogout = resolve; });
  let attempts = 0;
  await context.route("**/auth/v1/logout**", async route => {
    attempts += 1;
    if (attempts === 1) {
      await logoutGate;
      return route.fulfill({ status: 422, json: { message: "Sign-out request failed" } });
    }
    return route.fulfill({ status: 204 });
  });
  const mobile = width === 393;
  await page.setViewportSize({ width, height: 852 });
  await page.goto("/en/journal");
  const toggle = page.getByRole("banner").getByRole("button", { name: mobile ? "Menu" : "Account", exact: true });
  await toggle.click();
  const menu = page.locator(mobile ? "#mobile-more-menu" : "#desktop-account-links");
  if (!mobile) {
    await expect(menu).toBeVisible();
    await toggle.click();
    await expect(menu).toBeHidden();
    await toggle.click();
  }
  const logout = menu.getByRole("button", { name: "Log out", exact: true });
  try {
    await logout.click();
    await expect.poll(() => attempts).toBe(1);
    await expect(logout).toBeDisabled();
    await expect(logout).toHaveAttribute("aria-busy", "true");
    await expect(logout).toBeFocused();
    await logout.press("Enter");
    expect(attempts).toBe(1);
  } finally { releaseLogout(); }
  await expect(page.getByRole("alert").filter({ hasText: "Could not log out." })).toBeVisible();
  await expect(logout).toBeEnabled();
  await logout.click();
  await expect(page).toHaveURL("/en/login");
  expect(attempts).toBe(2);
});

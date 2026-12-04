import { expect, test } from "@playwright/test";
import { appApiPath, installHostedAuthFixture } from "./fixtures/hosted-auth";

const profile = {
  id: 7, username: "film-guide-reader", role: "USER",
  stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
  lists: [], recentRatings: [], recentReviews: [],
};

test("desktop Help guides expose their destinations and preserve the Watchlist after sign-in", async ({ page }) => {
  await installHostedAuthFixture(page.context());
  await page.route(url => Boolean(appApiPath(url.pathname)), route => {
    const path = appApiPath(new URL(route.request().url()).pathname);
    if (path === "/api/users/me" || path === "/api/profile/me") return route.fulfill({ json: profile });
    if (path === "/api/profile/me/social-links") return route.fulfill({ json: [] });
    return route.fulfill({ json: { content: [], number: 0, size: 12, totalPages: 0, totalElements: 0 } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/help");
  const article = page.getByRole("article");
  await expect(article.getByRole("link")).toHaveCount(9);
  const browse = article.getByRole("link", { name: "Open Films →", exact: true });
  await expect(browse).toHaveAttribute("href", "/en/films");
  await expect(article.getByRole("link", { name: "Open Watched Films →", exact: true })).toHaveAttribute("href", "/en/profile?view=collection&collection=watched");
  const watchlist = article.getByRole("link", { name: "Open Watchlist →", exact: true });
  expect((await watchlist.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await watchlist.press("Enter");
  await expect(page).toHaveURL(/\/en\/login\/?$/);
  await page.getByLabel("Email", { exact: true }).fill("fixture@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("fixture-password-only");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/profile\?view=collection&collection=watchlist$/);
  await expect(page.locator("#profile-collections")).toBeVisible();
});

test("Ukrainian Help links to the Watchlist on phones and tablets", async ({ page }) => {
  const watchlist = page.getByRole("article").getByRole("link", { name: "Список перегляду →", exact: true });
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/uk/help");
    await expect(watchlist).toBeVisible();
    await expect(watchlist).toHaveAttribute("href", "/uk/profile?view=collection&collection=watchlist");
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  }
});

test("tabbing through Help keeps the focused link above the mobile navigation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en/help");
  const links = page.getByRole("article").getByRole("link");
  const dock = page.getByRole("navigation", { name: "Main navigation" });
  const dockTop = (await dock.boundingBox())!.y;
  await links.first().focus();
  for (const [index, link] of (await links.all()).entries()) {
    if (index > 0) await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    const box = (await link.boundingBox())!;
    expect(box.y + box.height, await link.innerText()).toBeLessThanOrEqual(dockTop);
  }
});

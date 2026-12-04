import { expect, test } from "@playwright/test";

for (const { locale, width, from, to, menu, destination } of [
  { locale: "uk", width: 320, from: "settings", to: "movies", menu: "Усі розділи адмінки", destination: "Фільми" },
  { locale: "en", width: 1440, from: "movies", to: "articles", menu: "All admin sections", destination: "Journal editor" },
]) {
  test(`all admin destinations remain accessible from ${from} at ${width}px`, async ({ page }) => {
    await page.route("**/api/users/me", route => route.fulfill({ json: {
      id: 900010, username: "admin-fixture", displayName: "Administrator Example", role: "ADMIN",
    } }));
    await page.route("**/api/auth/refresh", route => route.fulfill({ status: 401, json: {} }));
    await page.route("**/api/**/unread-count", route => route.fulfill({ json: { count: 0 } }));
    await page.route("**/api/admin/settings", route => route.fulfill({ json: [] }));
    await page.route("**/api/admin/movies**", route => route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } }));
    await page.route("**/api/admin/movies/tmdb-quality", route => route.fulfill({ status: 503, json: {} }));
    await page.route("**/api/admin/articles**", route => route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } }));

    await page.setViewportSize({ width, height: width === 320 ? 640 : 900 });
    await page.goto(`/${locale}/admin/?view=${from}`);
    const hero = page.locator("main > header");
    await expect(hero.getByRole("navigation").getByRole("link", { name: destination, exact: true })).toBeHidden();
    const open = hero.getByRole("button", { name: menu, exact: true });
    await expect(open).toBeVisible();
    await open.press("Enter");
    const dialog = page.getByRole("dialog", { name: menu, exact: true });
    await expect(dialog.getByRole("link")).toHaveCount(12);
    await expect(dialog.locator('a[aria-current="page"]')).toHaveCount(1);
    if (width === 320) {
      await dialog.getByRole("link").last().focus();
      await expect(dialog.getByRole("link").last()).toBeInViewport();
      await expect(dialog.getByRole("button", { name: "Закрити", exact: true })).toBeInViewport();
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
    await open.press("Enter");
    await dialog.getByRole("link", { name: destination, exact: true }).press("Enter");
    await expect(page).toHaveURL(new RegExp(`[?&]view=${to}$`));
    await expect(dialog).toBeHidden();
    await open.press("Enter");
    await expect(dialog.getByRole("link", { name: destination, exact: true })).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  });
}

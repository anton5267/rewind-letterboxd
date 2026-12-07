import { expect, test, type Page } from "@playwright/test";

const admin = { id: 91070, username: "moderation-retry-admin", role: "ADMIN", displayName: "Moderation Retry Admin", avatarUrl: null };
const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 50 };

async function installFixture(page: Page, delayedSuccess = false) {
  let attempts = 0;
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ json: admin });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "admin-moderation-retry-focus" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/notifications/unread-count") return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/admin/settings") return route.fulfill({ json: [] });
    if (pathname === "/api/admin/activity") return route.fulfill({ json: {
      users: [],
      metrics: { averageWatched: 0, averageReviews: 0, averageAllLists: 0, averageCustomLists: 0, averageSessionMinutes: null, averageWatchlist: 0 },
    } });
    if (pathname === "/api/admin/moderation/queue") {
      attempts += 1;
      if (attempts < 3) return route.fulfill({ status: 503, json: {} });
      if (delayedSuccess) await new Promise(resolve => setTimeout(resolve, 350));
      return route.fulfill({ json: emptyPage });
    }
    if (pathname === "/api/admin/dashboard") return route.fulfill({ json: { users: 0, activeUsers: 0, hqUsers: 0, movies: 0, reviews: 0, hiddenReviews: 0 } });
    return route.fulfill({ json: emptyPage });
  });
  return () => attempts;
}

for (const [locale, width, dashboard, activity, queue, moderatorLogs] of [
  ["uk", 1440, "Панель адміністратора", "Список активності", "Черга модерації", "Журнал модераторів"],
  ["en", 393, "Admin dashboard", "Activity List", "Moderation queue", "Moderator Logs"],
] as const) {
  test(`admin activity and system navigation use the selected language in ${locale}`, async ({ page }) => {
    await installFixture(page);
    await page.setViewportSize({ width, height: 900 });
    const navigation = page.getByRole("navigation", { name: dashboard, exact: true });

    await page.goto(`/${locale}/admin?view=logs`);
    await expect(page.getByRole("heading", { name: activity, exact: true })).toBeVisible();
    if (width >= 768) {
      await page.goto(`/${locale}/admin?view=settings`);
      await navigation.getByRole("link", { name: queue, exact: true }).click();
      await expect(page).toHaveURL(/[?]view=moderation$/);
    }
    await page.goto(`/${locale}/admin?view=moderator-logs`);
    await expect(navigation.getByRole("link", { name: moderatorLogs, exact: true })).toHaveAttribute("aria-current", "page");
  });
}

test("Admin moderation queue keeps filters aligned across languages and widths", async ({ page }) => {
  await installFixture(page);
  for (const locale of ["uk", "en"]) {
    await page.goto(`/${locale}/admin?view=queue`);
    const queue = page.locator("section[aria-labelledby='moderation-heading']");
    const filters = queue.locator("fieldset");
    await expect(queue).toHaveAttribute("aria-busy", "false");
    for (const width of [1440, 768, 767, 393, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(filters.getByRole("combobox")).toHaveCSS("height", "44px");
      await expect(filters).toHaveCSS("display", width < 768 ? "grid" : "flex");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
});

test("Admin moderation queue Retry retains focus after repeated failure and returns to the queue after recovery", async ({ page }) => {
  const attempts = await installFixture(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/uk/admin?view=queue");
  const queue = page.locator("section[aria-labelledby='moderation-heading']");
  const retry = queue.getByRole("button", { name: "Спробувати ще" });
  await expect(retry).toBeVisible();
  await retry.focus();
  await retry.press("Enter");
  await expect.poll(attempts).toBe(2);
  const retryAgain = queue.getByRole("button", { name: "Спробувати ще" });
  await expect(retryAgain).toBeEnabled();
  await expect(queue).toHaveAttribute("aria-busy", "false");
  await expect(retryAgain).toBeFocused();
  await retryAgain.press("Enter");
  await expect.poll(attempts).toBe(3);
  await expect(queue.getByRole("heading", { name: "Список контенту для модерації" })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
});

test("Admin moderation queue Retry preserves a manual Tab move during delayed recovery", async ({ page }) => {
  const attempts = await installFixture(page, true);
  await page.setViewportSize({ width: 393, height: 844 });
  await page.goto("/en/admin?view=queue");
  const queue = page.locator("section[aria-labelledby='moderation-heading']");
  const retry = queue.getByRole("button", { name: "Retry", exact: true });
  await expect(retry).toBeVisible();
  await retry.focus();
  await retry.press("Enter");
  await expect.poll(attempts).toBe(2);
  const retryAgain = queue.getByRole("button", { name: "Retry", exact: true });
  await expect(retryAgain).toBeEnabled();
  await expect(queue).toHaveAttribute("aria-busy", "false");
  await expect(retryAgain).toBeFocused();
  await retryAgain.press("Enter");
  await expect.poll(attempts).toBe(3);
  await expect(queue).toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Tab");
  const manualFocus = await page.evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.trim() || document.activeElement?.tagName);
  await expect(queue).toHaveAttribute("aria-busy", "false");
  await expect(queue.getByRole("heading", { name: "List of Content for Moderation" })).not.toBeFocused();
  await expect.poll(() => page.evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.trim() || document.activeElement?.tagName)).toBe(manualFocus);
});

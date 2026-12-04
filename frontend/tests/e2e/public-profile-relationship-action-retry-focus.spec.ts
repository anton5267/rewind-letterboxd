import { expect, test, type Page, type Route } from "@playwright/test";

const viewer = { id: 95160, username: "relationship-viewer", role: "USER", displayName: "Relationship Viewer", avatarUrl: null };
const targetProfile = {
  id: 95161, username: "relationship-target", displayName: "Relationship Target", avatarUrl: null, hq: false,
  stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
  ratingDistribution: [], socialLinks: [], lists: [], recentReviews: [],
};
const emptyPage = { content: [], number: 0, size: 12, totalElements: 0, totalPages: 0 };

async function installFixture(page: Page, target: "follow" | "block", failures: number, delayedRecovery = false) {
  let attempts = 0;
  let following = false;
  let blocked = false;
  await page.route(/^https?:\/\/[^/]+\/api\//, async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ json: viewer });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "relationship-action-retry" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/users/95161/profile") return route.fulfill({ json: targetProfile });
    if (pathname === "/api/users/95161/follow-status") return route.fulfill({ json: { following } });
    if (pathname === "/api/users/95161/block-status") return route.fulfill({ json: { blocked } });
    if (pathname === `/api/users/95161/${target}` && route.request().method() === "POST") {
      attempts++;
      if (attempts <= failures) return route.fulfill({ status: 503, json: {} });
      if (delayedRecovery) await new Promise(resolve => setTimeout(resolve, 350));
      if (target === "follow") {
        following = true;
        return route.fulfill({ status: 204, body: "" });
      }
      blocked = true;
      return route.fulfill({ json: { blocked } });
    }
    if (pathname.endsWith("/followers") || pathname.endsWith("/following") || pathname.endsWith("/activity") || pathname.endsWith("/lists") || pathname.endsWith("/liked-reviews")) return route.fulfill({ json: emptyPage });
    if (pathname.includes("/collections/")) return route.fulfill({ json: emptyPage });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: [] });
  });
  return () => attempts;
}

test("signing in from a public profile restores the selected section", async ({ page }) => {
  const attempts = await installFixture(page, "follow", 0);
  let signedIn = false;
  await page.route("**/api/users/me", route => signedIn
    ? route.fulfill({ json: viewer })
    : route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/auth/login", route => {
    signedIn = true;
    return route.fulfill({ status: 204 });
  });
  const profilePath = "/en/users/95161?view=following#public-profile-following";
  await page.goto(profilePath);
  await page.getByRole("link", { name: /^Follow:/ }).click();
  await expect(page).toHaveURL("/en/login");
  await page.getByLabel("Email", { exact: true }).fill("fixture@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("fixture-password-only");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(profilePath);
  await expect(page.getByRole("heading", { name: "Relationship Target", exact: true })).toBeVisible();
  expect(attempts()).toBe(0);
});

for (const { target, lang, width } of [
  { target: "follow" as const, lang: "uk", width: 393 },
  { target: "block" as const, lang: "en", width: 1440 },
]) {
  test(`public profile ${target} action Retry focuses another failure and recovers (${lang}/${width})`, async ({ page }) => {
    const attempts = await installFixture(page, target, 2);
    await page.setViewportSize({ width, height: width < 500 ? 844 : 1000 });
    await page.goto(`/${lang}/users/95161`);
    const root = page.locator("main[aria-labelledby='public-profile-title']");
    const action = root.locator(`[data-relationship-action="${target}"]`);
    await expect(action).toBeEnabled();
    await action.focus();
    await action.press("Enter");
    const message = target === "follow" ? /змінити підписку/i : /change the block status/i;
    const retry = root.getByRole("alert").filter({ hasText: message }).getByRole("button", { name: /retry|спробувати/i });
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await expect.poll(attempts).toBe(2);
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await expect.poll(attempts).toBe(3);
    await expect(action).toBeFocused();
    await expect(action).toHaveCSS("outline-style", "solid");
    await expect(action).toHaveText(target === "follow" ? "Відписатися" : "Unblock");
  });
}

test("removing your own block leaves an incoming block active", async ({ page }) => {
  await installFixture(page, "block", 0);
  let blockedByViewer = false;
  const methods: string[] = [];
  await page.route("**/api/users/95161/block-status", route =>
    route.fulfill({ json: { blocked: true, blockedByViewer } }));
  await page.route("**/api/users/95161/block", route => {
    const method = route.request().method();
    methods.push(method);
    blockedByViewer = method === "POST";
    return route.fulfill({ json: { blocked: true, blockedByViewer } });
  });
  await page.goto("/en/users/95161");
  const root = page.getByRole("main");
  const action = root.locator('[data-relationship-action="block"]');
  await expect(action).toHaveText("Block");
  await expect(root.getByRole("link", { name: "Message", exact: true })).toHaveCount(0);
  await action.click();
  await expect(action).toHaveText("Unblock");
  await action.click();
  await expect(action).toHaveText("Block");
  await expect(root.getByRole("button", { name: "Follow", exact: true })).toHaveCount(0);
  await expect(root.getByRole("link", { name: "Message", exact: true })).toHaveCount(0);
  expect(methods).toEqual(["POST", "DELETE"]);
});

test("public profile follow action Retry respects a manual Tab during delayed recovery", async ({ page }) => {
  const attempts = await installFixture(page, "follow", 1, true);
  await page.setViewportSize({ width: 393, height: 844 });
  await page.goto("/en/users/95161");
  const root = page.locator("main[aria-labelledby='public-profile-title']");
  const action = root.locator('[data-relationship-action="follow"]');
  await expect(action).toBeEnabled();
  await action.focus();
  await action.press("Enter");
  const retry = root.getByRole("alert").filter({ hasText: "Could not change the follow status." }).getByRole("button", { name: "Retry" });
  await expect(retry).toBeFocused();
  await retry.press("Enter");
  await expect.poll(attempts).toBe(2);
  await page.keyboard.press("Tab");
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.dataset.manualTabTarget = "true";
  });
  const manualTarget = page.locator('[data-manual-tab-target="true"]');
  await expect(manualTarget).toBeFocused();
  await expect(action).toHaveText("Unfollow");
  await expect(manualTarget).toBeFocused();
  await expect(action).not.toBeFocused();
});

test("the confirmed follower count stays visible through failed network refreshes", async ({ page }) => {
  await installFixture(page, "follow", 0);
  let followers = 17;
  let following = false;
  let refreshHealthy = false;
  let statusReads = 0;
  const writes: string[] = [];
  await page.route("**/api/users/95161/follow-status", route => {
    statusReads++;
    if (writes.length && !refreshHealthy) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { following, followers, followingCount: following ? 4 : 3 } });
  });
  await page.route("**/api/users/95161/followers?**", route => {
    if (writes.length) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { ...emptyPage, totalElements: followers, totalPages: 3 } });
  });
  await page.route("**/api/users/95161/follow", route => {
    const method = route.request().method();
    writes.push(method);
    following = method === "POST";
    followers += following ? 1 : -1;
    return route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/users/95161");
  const count = page.getByRole("link", { name: "Followers", exact: true }).first();
  const action = page.locator('[data-relationship-action="follow"]');
  await expect(count).toHaveText("17");
  await action.click();
  await expect(action).toHaveText("Unfollow");
  await expect(count).toHaveText("18");
  await action.click();
  await expect(action).toHaveText("Follow");
  await expect(count).toHaveText("17");

  const retry = page.getByRole("alert").filter({ hasText: "Could not load the follow status." }).getByRole("button", { name: "Retry" });
  const readsBeforeRetry = statusReads;
  await retry.click();
  await expect.poll(() => statusReads).toBe(readsBeforeRetry + 1);
  await expect(retry).toBeFocused();
  await expect(count).toHaveText("17");

  refreshHealthy = true;
  followers = 19;
  await retry.click();
  await expect(action).toBeFocused();
  await expect(count).toHaveText("19");
  expect(writes).toEqual(["POST", "DELETE"]);
});

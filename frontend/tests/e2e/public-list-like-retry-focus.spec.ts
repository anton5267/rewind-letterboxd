import { expect, test, type Page, type Route } from "@playwright/test";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession, signInHostedFixture } from "./fixtures/hosted-auth";

const user = { id: 985010, username: "list-like-owner", role: "USER", displayName: "List Like Owner", avatarUrl: null };
const list = {
  id: 985000, name: "Like retry list", description: "A public list for retry focus coverage.", ownerId: 985011,
  ownerUsername: "FilmOracle", ownerAvatarUrl: null, tags: [], likeCount: 3, movies: [],
};

async function installFixture(page: Page, mode: "status" | "mutation") {
  let attempts = 0;
  await installHostedAuthFixture(page.context());
  await seedHostedAuthSession(page.context(), "fixture-access-7");
  await page.route(/^https?:\/\/[^/]+\/api\//, async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ json: user });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "list-like-retry" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/notifications/unread-count") return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/lists/public/985000") return route.fulfill({ json: list });
    if (pathname === "/api/lists/public/985000/like-status") {
      if (mode !== "status") return route.fulfill({ json: { liked: false, likes: 3 } });
      attempts++;
      if (attempts < 3) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { liked: false, likes: 3 } });
    }
    if (pathname === "/api/lists/985000/likes" && route.request().method() === "POST") {
      if (mode !== "mutation") return route.fulfill({ status: 204 });
      attempts++;
      if (attempts < 3) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: [] });
  });
  return () => attempts;
}

async function openSurface(page: Page, mode: "desktop" | "phone") {
  if (mode === "phone") {
    await page.getByRole("button", { name: "Інформація про список" }).click();
    return page.getByRole("dialog", { name: "Like retry list" });
  }
  return page.locator("[data-public-list-actions]");
}

test("the public list count follows the reaction response when the page snapshot is older", async ({ page }) => {
  await installFixture(page, "mutation");
  await page.route("**/api/lists/public/985000/like-status", route => route.fulfill({ json: { liked: false, likes: 8 } }));
  await page.route("**/api/lists/985000/likes", route => route.fulfill({ status: 204 }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/uk/lists/public/985000");
  const actions = page.locator("[data-public-list-actions]");
  const reaction = actions.locator("[data-list-like-action]");
  await expect(reaction).toBeEnabled();
  await expect(actions.getByText(/^8\s/)).toBeVisible();
  await reaction.click();
  await expect(reaction).toHaveAttribute("aria-pressed", "true");
  await expect(actions.getByText(/^9\s/)).toBeVisible();
  await reaction.click();
  await expect(reaction).toHaveAttribute("aria-pressed", "false");
  await expect(actions.getByText(/^8\s/)).toBeVisible();
});

test("a delayed list like from the previous account cannot change the active account's reaction", async ({ context, page }) => {
  await installHostedAuthFixture(context);
  let release = () => {};
  const pendingWrite = new Promise<void>(resolve => { release = resolve; });
  const statusReaders: number[] = [];
  await context.route(url => Boolean(appApiPath(url.pathname)), async route => {
    const request = route.request();
    const path = appApiPath(new URL(request.url()).pathname);
    const viewer = request.headers().authorization?.endsWith("6") ? 6 : 7;
    if (path === "/api/users/me") return route.fulfill({ json: { ...user, id: viewer } });
    if (path === "/api/lists/public/985000") return route.fulfill({ json: list });
    if (path === "/api/lists/public/985000/like-status") {
      statusReaders.push(viewer);
      return route.fulfill({ json: { liked: false, likes: 3 } });
    }
    if (path === "/api/lists/985000/likes") {
      expect(viewer).toBe(7);
      expect(request.method()).toBe("POST");
      await pendingWrite;
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith("unread-count")) return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0 } });
  });
  await signInHostedFixture(page, "en");
  await page.goto("/en/lists/public/985000");
  const reaction = page.locator("[data-public-list-actions] [data-list-like-action]");
  const request = page.waitForRequest("**/api/lists/985000/likes");
  const response = page.waitForResponse("**/api/lists/985000/likes");
  try {
    await reaction.click();
    await request;
    const other = await context.newPage();
    await other.goto("/en/email-action/#rewind_action=signup&type=email&token_hash=fixture-next-account");
    const switched = page.waitForResponse(value => appApiPath(new URL(value.url()).pathname) === "/api/users/me"
      && value.request().headers().authorization?.endsWith("6") === true);
    await other.getByRole("button", { name: "Confirm email", exact: true }).click();
    expect((await (await switched).json()).id).toBe(6);
    await expect.poll(() => statusReaders.includes(6)).toBe(true);
    await expect(reaction).toHaveAttribute("aria-pressed", "false");
    await expect(reaction).toBeEnabled();
  } finally {
    release();
  }
  await (await response).finished();
  await page.waitForLoadState("networkidle");
  await expect(reaction).toHaveAttribute("aria-pressed", "false");
});

for (const mode of ["desktop", "phone"] as const) {
  test(`Public List like-status Retry remains focused after repeat failure and focuses action on recovery (${mode})`, async ({ page }) => {
    const attempts = await installFixture(page, "status");
    await page.setViewportSize(mode === "phone" ? { width: 393, height: 900 } : { width: 1440, height: 1000 });
    await page.goto("/uk/lists/public/985000");
    await expect.poll(attempts).toBe(1);
    const surface = await openSurface(page, mode);
    const retry = surface.locator("[data-list-like-status-error] [data-retry-button]");
    await expect(retry).toBeVisible();
    await retry.focus();
    await retry.press("Enter");
    await expect.poll(attempts).toBe(2);
    const repeated = surface.locator("[data-list-like-status-error] [data-retry-button]");
    await expect(repeated).toBeFocused();
    await repeated.press("Enter");
    await expect.poll(attempts).toBe(3);
    await expect(surface.locator("[data-list-like-action]")).toBeFocused();
  });

  test(`Public List like mutation Retry remains actionable after repeat failure (${mode})`, async ({ page }) => {
    const attempts = await installFixture(page, "mutation");
    await page.setViewportSize(mode === "phone" ? { width: 393, height: 900 } : { width: 1440, height: 1000 });
    await page.goto("/uk/lists/public/985000");
    const surface = await openSurface(page, mode);
    const like = surface.locator("[data-list-like-action]");
    await expect(like).toBeVisible();
    await expect(like).toBeEnabled();
    await like.focus();
    await like.press("Enter");
    await expect.poll(attempts).toBe(1);
    let retry = surface.locator("[data-list-like-mutation-error] [data-retry-button]");
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await expect.poll(attempts).toBe(2);
    retry = surface.locator("[data-list-like-mutation-error] [data-retry-button]");
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await expect.poll(attempts).toBe(3);
    await expect(like).toBeFocused();
    await expect(like).toHaveAttribute("aria-pressed", "true");
  });
}

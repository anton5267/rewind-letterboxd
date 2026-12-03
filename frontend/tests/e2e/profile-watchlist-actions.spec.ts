import { expect, test } from "@playwright/test";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

for (const width of [393, 1440]) {
  test(`Watchlist privacy survives navigation and clear can recover inside its dialog at ${width}px`, async ({ context, page }) => {
    await installHostedAuthFixture(context);
    await seedHostedAuthSession(context, "fixture-access-7");
    const owner = { id: 7, username: "watchlist-reader", displayName: "Watchlist Reader", role: "USER", email: "fixture@example.invalid" };
    const film = { id: 95201, title: "Watchlist film", releaseDate: "2021-01-01", rating: 4, photoUrl: null };
    const emptyPage = { content: [], number: 0, size: 24, totalElements: 0, totalPages: 0 };
    let isPublic = true;
    let cleared = false;
    let clears = 0;
    let profileReads = 0;
    const privacyWrites: boolean[] = [];
    await context.route(url => Boolean(appApiPath(url.pathname)), route => {
      const request = route.request();
      const path = appApiPath(new URL(request.url()).pathname);
      const watchlist = { id: 95202, name: "Watchlist", listType: "WATCHLIST", isPublic };
      if (path === "/api/users/me") return route.fulfill({ json: owner });
      if (path === "/api/profile/me") {
        profileReads++;
        return route.fulfill({ json: {
          ...owner, avatarUrl: null, supabaseLinked: true,
          stats: { ratings: 0, reviews: 0, watched: 0, watchlist: cleared ? 0 : 1, favorites: 0 },
          lists: [watchlist],
          recentRatings: [], recentReviews: [],
        } });
      }
      if (path === "/api/profile/me/watchlist/visibility") {
        isPublic = request.postDataJSON().isPublic;
        privacyWrites.push(isPublic);
        return route.fulfill({ json: { isPublic } });
      }
      if (path === "/api/profile/me/watchlist") {
        if (request.method() === "DELETE") {
          clears++;
          if (clears === 1) return route.fulfill({ status: 503, json: {} });
          cleared = true;
          return route.fulfill({ json: { removed: 1 } });
        }
        return route.fulfill({ json: cleared ? emptyPage : { ...emptyPage, content: [film], totalElements: 1, totalPages: 1 } });
      }
      if (path === "/api/lists/my") return route.fulfill({ json: [{ ...watchlist, tags: [], description: null }] });
      if (path === "/api/lists/95202/items") return route.fulfill({ json: cleared ? [] : [{ id: 95203, position: 0, movie: film }] });
      if (path === "/api/profile/me/social-links") return route.fulfill({ json: [] });
      if (path === "/api/newsletter/subscription") return route.fulfill({ json: { subscribed: false } });
      if (path.endsWith("unread-count")) return route.fulfill({ json: { count: 0 } });
      return route.fulfill({ json: emptyPage });
    });

    await page.setViewportSize({ width, height: 900 });
    await page.goto("/en/profile?view=collection&collection=watchlist");
    const actions = page.getByRole("region", { name: "Watchlist actions" });
    const makePrivate = actions.getByRole("button", { name: "Make this list private" });
    const makePublic = actions.getByRole("button", { name: "Make this list public" });
    await makePrivate.click({ timeout: 5000 });
    await expect(makePublic).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Profile", exact: true });
    await nav.getByRole("link", { name: "Profile", exact: true }).click();
    await expect(actions).toHaveCount(0);
    await page.goBack();
    await expect(makePublic).toBeVisible();
    expect(privacyWrites).toEqual([false]);
    expect(profileReads).toBe(1);

    const clear = actions.getByRole("button", { name: "Clear watchlist", exact: true });
    await clear.click();
    const dialog = page.getByRole("alertdialog", { name: "Clear watchlist?" });
    const confirm = dialog.getByRole("button", { name: "Clear watchlist", exact: true });
    await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    await confirm.press("Enter");
    await expect(dialog.getByRole("alert")).toHaveText("Could not update your Watchlist. Please try again.");
    await expect(confirm).toBeFocused();
    await expect(page.locator("#profile-collection-content article")).toHaveCount(1);
    await confirm.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(clear).toBeFocused();
    await expect(actions.getByRole("status")).toContainText("Watchlist cleared.");
    await expect(page.locator("#profile-collection-content article")).toHaveCount(0);
    expect(clears).toBe(2);
    await nav.getByRole("link", { name: "Profile", exact: true }).click();
    await expect(page.locator("#profile-statistics article").filter({ hasText: "Watchlist" }).locator("strong")).toHaveText("0");
  });
}

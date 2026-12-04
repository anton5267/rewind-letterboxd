import { expect, test, type BrowserContext } from "@playwright/test";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

async function installDeletionFixture(context: BrowserContext, logoutStatus = 204) {
  await installHostedAuthFixture(context);
  const sessionKey = await seedHostedAuthSession(context, "fixture-access-7");
  let releaseLogout!: () => void;
  const logoutGate = new Promise<void>(resolve => { releaseLogout = resolve; });
  await context.route("**/auth/v1/logout**", async route => {
    await logoutGate;
    if (logoutStatus === 204) return route.fulfill({ status: 204, body: "" });
    await route.fulfill({ status: logoutStatus, json: { message: "Sign-out request failed" } });
  });

  const profile = {
    id: 7, username: "fixture-owner", displayName: "Fixture Owner", email: "fixture@example.invalid",
    avatarUrl: null, bannerUrl: null, givenName: null, familyName: null, bio: null, location: null,
    website: null, pronoun: null, role: "USER", replyPreference: "ANYONE", pinnedListId: null,
    supabaseLinked: true, lists: [], recentRatings: [], recentReviews: [],
    stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
  };
  const deletionPasswords: string[] = [];
  await context.route(url => url.pathname.startsWith("/api/"), async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const viewer = request.headers().authorization?.endsWith("6")
      ? { ...profile, id: 6, username: "second-viewer", displayName: "Second Viewer" }
      : profile;
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: viewer.id, username: viewer.username, role: viewer.role } });
    if (pathname === "/api/profile/me" && request.method() === "GET") return route.fulfill({ json: viewer });
    if (pathname === "/api/profile/me" && request.method() === "DELETE") {
      deletionPasswords.push(String(request.postDataJSON()?.currentPassword ?? ""));
      if (deletionPasswords.at(-1) !== "correct-password") return route.fulfill({ status: 400, json: { message: "Current password is incorrect" } });
      return route.fulfill({ status: 204, body: "" });
    }
    if (pathname === "/api/profile/me/favorites") return route.fulfill({ json: { content: [], number: 0, size: 24, totalPages: 0, totalElements: 0 } });
    if (pathname === "/api/profile/me/social-links") return route.fulfill({ json: [] });
    if (pathname === "/api/newsletter/subscription") return route.fulfill({ json: { subscribed: false } });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/lists/my") return route.fulfill({ json: [] });
    return route.fulfill({ json: { content: [], number: 0, size: 24, totalPages: 0, totalElements: 0 } });
  });
  return { sessionKey, deletionPasswords, releaseLogout };
}

test("hosted account deletion asks for confirmation, preserves the session on rejection, then signs out", async ({ context, page }) => {
  const { sessionKey, deletionPasswords, releaseLogout } = await installDeletionFixture(context);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/uk/delete-account");
  await page.getByRole("link", { name: /Відкрити форму видалення акаунта/ }).press("Enter");
  await expect(page.locator("main")).toHaveAttribute("aria-busy", "false", { timeout: 15_000 });
  const session = () => page.evaluate(key => localStorage.getItem(key), sessionKey);
  await expect.poll(session).not.toBeNull();
  const form = page.locator('form[aria-labelledby="profile-delete-form-title"]');
  await expect(form).toBeVisible();
  const password = form.getByLabel("Поточний пароль");
  const submit = form.getByRole("button", { name: "Видалення акаунта", exact: true });

  await password.fill("incorrect-password");
  await submit.click();
  const confirmation = page.getByRole("alertdialog");
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Скасувати" }).click();
  expect(deletionPasswords).toEqual([]);

  await submit.click();
  await confirmation.getByRole("button", { name: "Видалення акаунта", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Не вдалося видалити акаунт");
  await expect(page).toHaveURL(/\/uk\/profile#profile-delete-form-title$/);
  await expect.poll(session).not.toBeNull();
  expect(deletionPasswords).toEqual(["incorrect-password"]);

  await password.fill("correct-password");
  await submit.click();
  const logoutStarted = page.waitForRequest(request => new URL(request.url()).pathname === "/auth/v1/logout");
  try {
    await confirmation.getByRole("button", { name: "Видалення акаунта", exact: true }).click();
    await logoutStarted;
    await expect(form).toHaveAttribute("aria-busy", "true");
    await expect(password).toBeDisabled();
    await expect(password).toHaveValue("");
    await expect(form.getByRole("button", { name: "Видалення…", exact: true })).toBeDisabled();
  } finally {
    releaseLogout();
  }
  await expect(page).toHaveURL(/\/uk\/home$/);
  await expect.poll(session).toBeNull();
  const completed = page.getByRole("status").filter({ hasText: "Ваш акаунт видалено." });
  await expect(completed).toBeInViewport();
  await expect(completed).toBeFocused();
  expect((await completed.boundingBox())!.y).toBeGreaterThanOrEqual((await page.getByRole("banner").boundingBox())!.height);
  expect(deletionPasswords).toEqual(["incorrect-password", "correct-password"]);
});

test("mobile profile settings open account deletion in English", async ({ context, page }) => {
  const { releaseLogout } = await installDeletionFixture(context);
  releaseLogout();
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/profile?settings=profile");
  const deletionLink = page.getByRole("navigation", { name: "Profile actions" }).getByRole("link", { name: "Delete account", exact: true });
  await expect(deletionLink).toBeVisible();
  expect((await deletionLink.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await deletionLink.click();
  await expect(page).toHaveURL(/\/en\/profile#profile-delete-form-title$/);
  const form = page.locator('form[aria-labelledby="profile-delete-form-title"]');
  await form.getByLabel("Current password").fill("correct-password");
  await form.getByRole("button", { name: "Delete account", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete account", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/home$/);
  const completed = page.getByRole("status").filter({ hasText: "Your account was deleted." });
  await expect(completed).toBeInViewport();
  await expect(completed).toBeFocused();
  await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 393);
});

test("switching accounts discards a pending deletion confirmation and password", async ({ context, page }) => {
  const { deletionPasswords } = await installDeletionFixture(context);
  await page.goto("/uk/profile#profile-delete-form-title");
  const form = page.locator('form[aria-labelledby="profile-delete-form-title"]');
  const password = form.getByLabel("Поточний пароль");
  await password.fill("first-viewer-password");
  await form.getByRole("button", { name: "Видалення акаунта", exact: true }).click();
  const confirmation = page.getByRole("alertdialog");
  await expect(confirmation).toBeVisible();

  const other = await context.newPage();
  await other.goto("/en/email-action/#rewind_action=signup&type=email&token_hash=fixture-next-account");
  await other.getByRole("button", { name: "Confirm email", exact: true }).click();
  await expect(other).toHaveURL(/\/en\/films\/?$/);
  await expect(page.getByRole("heading", { name: "Second Viewer", exact: true })).toBeVisible();
  await expect(confirmation).toBeHidden();
  await expect(password).toHaveValue("");
  expect(deletionPasswords).toEqual([]);
});

test("a sign-out error preserves the completed deletion and keeps its form disabled", async ({ context, page }) => {
  const { deletionPasswords, releaseLogout } = await installDeletionFixture(context, 422);
  releaseLogout();
  await page.goto("/uk/profile#profile-delete-form-title");
  const form = page.locator('form[aria-labelledby="profile-delete-form-title"]');
  const password = form.getByLabel("Поточний пароль");
  const submit = form.getByRole("button", { name: "Видалення акаунта", exact: true });
  await password.fill("correct-password");
  await submit.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Видалення акаунта", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Акаунт видалено. Не вдалося завершити сеанс");
  await expect(form).toHaveAttribute("aria-busy", "false");
  await expect(password).toHaveValue("");
  await expect(submit).toBeDisabled();
  await expect(page).toHaveURL(/\/uk\/profile#profile-delete-form-title$/);
  expect(deletionPasswords).toEqual(["correct-password"]);
});

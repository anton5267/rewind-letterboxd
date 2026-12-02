import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

test("hosted account deletion asks for confirmation, preserves the session on rejection, then signs out", async ({ context, page }) => {
  await installHostedAuthFixture(context);
  const sessionKey = await seedHostedAuthSession(context);
  await context.route("**/auth/v1/logout**", route => route.fulfill({ status: 204, body: "" }));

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
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 7, username: "fixture-owner", role: "USER" } });
    if (pathname === "/api/profile/me" && request.method() === "GET") return route.fulfill({ json: profile });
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

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/uk/profile#profile-delete-form-title");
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
  await page.getByRole("alertdialog").getByRole("button", { name: "Видалення акаунта", exact: true }).click();
  await expect(page).toHaveURL(/\/uk\/home$/);
  await expect.poll(session).toBeNull();
  expect(deletionPasswords).toEqual(["incorrect-password", "correct-password"]);
});

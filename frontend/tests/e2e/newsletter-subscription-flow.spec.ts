import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, signInHostedFixture } from "./fixtures/hosted-auth";

for (const locale of ["uk", "en"] as const) test(`${locale} newsletter preference saves, persists after reload, and can be disabled`, async ({ page, context }) => {
  await installHostedAuthFixture(context);
  let subscribed = false;
  const writes: boolean[] = [];

  await context.route(url => url.pathname.startsWith("/api/"), route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 99021, username: "newsletter-member", role: "USER" } });
    if (pathname === "/api/profile/me") return route.fulfill({ json: {
      id: 99021, username: "newsletter-member", displayName: "Newsletter Member", email: "fixture@example.invalid",
      avatarUrl: null, bannerUrl: null, bio: "", location: "", website: "", pronoun: "", role: "USER",
      replyPreference: "ANYONE", pinnedListId: null, supabaseLinked: true, lists: [], recentRatings: [], recentReviews: [],
      stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
    } });
    if (pathname === "/api/newsletter/subscription" && request.method() === "PUT") {
      subscribed = Boolean(request.postDataJSON().subscribed);
      writes.push(subscribed);
      return route.fulfill({ json: { subscribed } });
    }
    if (pathname === "/api/newsletter/subscription") return route.fulfill({ json: { subscribed } });
    if (pathname === "/api/profile/me/social-links") return route.fulfill({ json: [] });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/lists/my") return route.fulfill({ json: [] });
    return route.fulfill({ json: { content: [], number: 0, size: 24, totalPages: 0, totalElements: 0 } });
  });

  await signInHostedFixture(page, locale);
  await page.setViewportSize({ width: locale === "uk" ? 393 : 1440, height: 900 });
  await page.goto(`/${locale}/profile`);
  await page.getByRole("button", { name: locale === "uk" ? "Налаштування акаунта" : "Edit Profile", exact: true }).click();
  const advanced = page.locator("details[data-profile-settings-more]");
  await advanced.locator("summary").click();
  const section = advanced.locator('[aria-labelledby="newsletter-settings"]');
  const checkboxName = locale === "uk" ? "Отримувати нові випуски на email" : "Receive new issues by email";
  const checkbox = section.getByRole("checkbox", { name: checkboxName });
  await expect(checkbox).toBeVisible();
  await expect(checkbox).not.toBeChecked();

  const enableResponse = page.waitForResponse(response => response.url().endsWith("/api/newsletter/subscription") && response.request().method() === "PUT");
  await checkbox.focus();
  await checkbox.press("Space");
  const enabled = await enableResponse;
  expect(enabled.status()).toBe(200);
  await expect(enabled.json()).resolves.toMatchObject({ subscribed: true });
  await expect(section.getByRole("status").filter({ hasText: locale === "uk" ? "Налаштування бюлетеня збережено." : "Newsletter settings saved." })).toBeVisible();
  await expect(checkbox).toBeFocused();

  await page.reload();
  await advanced.locator("summary").click();
  await expect(section.getByRole("checkbox", { name: checkboxName })).toBeChecked();

  const disableResponse = page.waitForResponse(response => response.url().endsWith("/api/newsletter/subscription") && response.request().method() === "PUT");
  await section.getByRole("checkbox", { name: checkboxName }).click();
  const disabled = await disableResponse;
  expect(disabled.status()).toBe(200);
  await expect(disabled.json()).resolves.toMatchObject({ subscribed: false });
  expect(writes).toEqual([true, false]);
});

test("switching accounts discards a failed newsletter change when the new preference cannot load", async ({ page, context }) => {
  await installHostedAuthFixture(context);
  const writes: number[] = [];
  let newAccountReads = 0;
  await context.route(url => url.pathname.startsWith("/api/"), route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const id = request.headers().authorization?.endsWith("6") ? 6 : 7;
    if (path === "/api/users/me" || path === "/api/profile/me") return route.fulfill({ json: {
      id, username: `newsletter-reader-${id}`, role: "USER", lists: [], recentReviews: [], recentRatings: [],
      stats: { watched: 0, watchlist: 0, favorites: 0, reviews: 0, ratings: 0 },
    } });
    if (path === "/api/newsletter/subscription") {
      if (request.method() === "PUT") {
        writes.push(id);
        return route.fulfill({ status: 503, json: {} });
      }
      if (id === 6 && ++newAccountReads === 1) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { subscribed: id === 6 } });
    }
    if (path.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (path.endsWith("/social-links") || path === "/api/lists/my") return route.fulfill({ json: [] });
    return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0 } });
  });

  await signInHostedFixture(page, "en");
  await page.goto("/en/profile#newsletter-settings");
  const section = page.locator('[aria-labelledby="newsletter-settings"]');
  const checkbox = section.getByRole("checkbox", { name: "Receive new issues by email" });
  await checkbox.click();
  await expect(section.getByRole("alert")).toBeVisible();
  expect(writes).toEqual([7]);

  const other = await context.newPage();
  const initialProfile = other.waitForResponse(response => response.url().endsWith("/api/users/me") && response.request().headers().authorization?.endsWith("7") === true);
  await other.goto("/en/email-action/#rewind_action=signup&type=email&token_hash=fixture-next-account");
  await (await initialProfile).finished();
  await other.getByRole("button", { name: "Confirm email", exact: true }).click();
  await expect(other).toHaveURL(/\/en\/films\/?$/);
  await expect.poll(() => newAccountReads).toBe(1);
  await expect(section).toHaveAttribute("aria-busy", "false");
  const retry = section.getByRole("button", { name: "Retry", exact: true });
  await expect(retry).toHaveCount(1);
  await expect(checkbox).toBeHidden();
  await retry.click();
  await expect(checkbox).toBeChecked();
  expect(newAccountReads).toBe(2);
  expect(writes).toEqual([7]);
});

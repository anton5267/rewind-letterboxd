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
  await page.goto(`/${locale}/profile#newsletter-settings`);
  const section = page.locator("#newsletter-settings").locator("..");
  const checkboxName = locale === "uk" ? "Отримувати нові випуски на email" : "Receive new issues by email";
  const checkbox = section.getByRole("checkbox", { name: checkboxName });
  await expect(checkbox).toBeVisible();
  await expect(checkbox).not.toBeChecked();

  const enableResponse = page.waitForResponse(response => response.url().endsWith("/api/newsletter/subscription") && response.request().method() === "PUT");
  await checkbox.click();
  const enabled = await enableResponse;
  expect(enabled.status()).toBe(200);
  await expect(enabled.json()).resolves.toMatchObject({ subscribed: true });
  await expect(page.getByRole("status").filter({ hasText: locale === "uk" ? "Налаштування бюлетеня збережено." : "Newsletter settings saved." })).toBeVisible();

  await page.reload();
  await expect(section.getByRole("checkbox", { name: checkboxName })).toBeChecked();

  const disableResponse = page.waitForResponse(response => response.url().endsWith("/api/newsletter/subscription") && response.request().method() === "PUT");
  await section.getByRole("checkbox", { name: checkboxName }).click();
  const disabled = await disableResponse;
  expect(disabled.status()).toBe(200);
  await expect(disabled.json()).resolves.toMatchObject({ subscribed: false });
  expect(writes).toEqual([true, false]);
});

import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, signInHostedFixture } from "./fixtures/hosted-auth";

const poster = "https://images.example.invalid/poster.png";
const profile = {
  id: 7, username: "simchuk", displayName: "Emma Cerys", email: "emmacerys@gmail.com",
  avatarUrl: poster, bannerUrl: poster, bio: "Obsessed with great directing, bold storytelling, and films that stick with you long after the credits roll.",
  location: "USA", website: "", pronoun: "She / her", role: "USER", replyPreference: "ANYONE", pinnedListId: null,
  supabaseLinked: true, lists: [], recentRatings: [], recentReviews: [],
  stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 4 },
};
const favorites = {
  content: ["Babylon", "The Holiday", "Whiplash", "Dead Poets Society"].map((title, index) => ({
    id: index + 1, title, releaseDate: null, rating: null, photoUrl: poster,
  })),
  number: 0, size: 24, totalPages: 1, totalElements: 4,
};

for (const locale of ["uk", "en"] as const) test(`${locale} manual social URLs remain editable from Connections`, async ({ context, page }) => {
  await installHostedAuthFixture(context);
  await context.route("https://images.example.invalid/**", route => route.fulfill({
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAZkAAAAASUVORK5CYII=", "base64"),
  }));
  await context.route(url => url.pathname.startsWith("/api/"), route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/users/me") return route.fulfill({ json: { id: 7, username: "simchuk", role: "USER" } });
    if (path === "/api/profile/me") return route.fulfill({ json: profile });
    if (path === "/api/profile/me/favorites") return route.fulfill({ json: favorites });
    if (path === "/api/profile/me/social-links") return route.fulfill({ json: [{ platform: "instagram", url: "https://instagram.com/example" }] });
    if (path.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (path === "/api/newsletter/subscription") return route.fulfill({ json: { subscribed: false } });
    if (path === "/api/lists/my") return route.fulfill({ json: [] });
    return route.fulfill({ json: { content: [], number: 0, size: 24, totalPages: 0, totalElements: 0 } });
  });

  await page.setViewportSize({ width: 393, height: 852 });
  await signInHostedFixture(page, locale);
  await page.goto(`/${locale}/profile?settings=connections`);
  await expect(page.locator("main")).toHaveAttribute("aria-busy", "false");
  const form = page.locator('form[aria-labelledby="social-links-settings"]');
  await expect(form).toBeVisible();
  const otherLinks = form.locator("details[data-other-social-links]");
  await otherLinks.locator("summary").click();
  for (const platform of ["website", "tiktok", "letterboxd"]) {
    await expect(form.locator(`#social-link-${platform}`)).toBeVisible();
  }
  await form.getByRole("button", { name: locale === "uk" ? /Instagram/ : /Instagram/ }).click();
  await expect(form.getByLabel(/Instagram URL/i)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
});

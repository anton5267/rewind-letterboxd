import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { installHostedAuthFixture, signInHostedFixture } from "./fixtures/hosted-auth";

const posterNames = ["profile-babylon", "profile-holiday", "profile-whiplash", "profile-dead-poets-society"];
const avatar = "https://figma-assets.example.invalid/account-settings-avatar.jpg";
const banner = "https://figma-assets.example.invalid/account-settings-banner.png";
const profile = {
  id: 7, username: "simchuk", displayName: "Emma Cerys", email: "emmacerys@gmail.com",
  avatarUrl: avatar, bannerUrl: banner, bio: "Films that stay with you.", location: "USA", website: "",
  pronoun: "She / her", role: "USER", replyPreference: "ANYONE", pinnedListId: null, supabaseLinked: true,
  lists: [], recentRatings: [], recentReviews: [], stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 4 },
};
const favorites = {
  content: ["Babylon", "The Holiday", "Whiplash", "Dead Poets Society"].map((title, index) => ({
    id: index + 1, title, releaseDate: null, rating: null, photoUrl: `https://figma-assets.example.invalid/${posterNames[index]}.png`,
  })),
  number: 0, size: 24, totalPages: 1, totalElements: 4,
};

for (const locale of ["uk", "en"] as const) test(`${locale} mobile settings overview shows editable X and Instagram links`, async ({ context, page }) => {
  await installHostedAuthFixture(context);
  await context.route("https://figma-assets.example.invalid/**", route => {
    const filename = new URL(route.request().url()).pathname.split("/").at(-1) ?? "";
    const allowed = filename === "account-settings-avatar.jpg" || filename === "account-settings-banner.png" || posterNames.some(name => filename === `${name}.png`);
    const file = allowed ? filename : "account-settings-banner.png";
    return route.fulfill({
      path: resolve(process.cwd(), "tests/e2e/fixtures/figma", file),
      contentType: file.endsWith(".jpg") ? "image/jpeg" : "image/png",
    });
  });
  let socialLinks = [{ platform: "x", url: "https://x.com/example" }];
  const writes: unknown[] = [];
  await context.route(url => url.pathname.startsWith("/api/"), async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/users/me") return route.fulfill({ json: { id: 7, username: "simchuk", role: "USER" } });
    if (path === "/api/profile/me") return route.fulfill({ json: profile });
    if (path === "/api/profile/me/favorites") return route.fulfill({ json: favorites });
    if (path === "/api/profile/me/social-links" && request.method() === "PUT") {
      socialLinks = request.postDataJSON() as typeof socialLinks;
      writes.push(socialLinks);
      return route.fulfill({ json: socialLinks });
    }
    if (path === "/api/profile/me/social-links") return route.fulfill({ json: socialLinks });
    if (path.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (path === "/api/newsletter/subscription") return route.fulfill({ json: { subscribed: false } });
    if (path === "/api/lists/my") return route.fulfill({ json: [] });
    return route.fulfill({ json: { content: [], number: 0, size: 24, totalPages: 0, totalElements: 0 } });
  });

  await page.setViewportSize({ width: 393, height: 1950 });
  await signInHostedFixture(page, locale);
  await page.goto(`/${locale}/profile?settings=profile`);
  await expect(page.locator("main")).toHaveAttribute("aria-busy", "false");

  const section = page.locator('main[aria-labelledby="account-settings-title"]');
  const connectionsHeading = section.locator("#social-links-settings");
  const xCard = section.locator('[data-social-connection-card="x"]');
  const instagramCard = section.locator('[data-social-connection-card="instagram"]');
  await expect(connectionsHeading).toBeVisible();
  await expect(connectionsHeading).toHaveText(locale === "uk" ? "Підключення" : "Connections");
  const accountLinks = section.getByRole("navigation", { name: locale === "uk" ? "Дії профілю" : "Profile actions" });
  await expect(accountLinks.getByRole("link", { name: locale === "uk" ? "Змінити пароль" : "Change password" })).toHaveAttribute("href", `/${locale}/profile?settings=authentication`);
  await expect(accountLinks.getByRole("link", { name: locale === "uk" ? "Видалення акаунта" : "Delete account" })).toHaveAttribute("href", `/${locale}/profile#profile-delete-form-title`);
  await expect(xCard).toContainText("X");
  await expect(instagramCard).toContainText("Instagram");
  await expect(xCard.getByRole("button", { name: locale === "uk" ? /змінити посилання/i : /edit link/i })).toBeVisible();
  const addLink = instagramCard.getByRole("button", { name: locale === "uk" ? /додати посилання/i : /add link/i });
  await expect(addLink).toBeVisible();
  await expect(section.locator("#social-link-instagram")).toHaveCount(0);

  const headingY = (await connectionsHeading.boundingBox())!.y;
  const xTitleY = (await xCard.locator("h3").boundingBox())!.y;
  const instagramTitleY = (await instagramCard.locator("h3").boundingBox())!.y;
  const sectionOrder = await Promise.all([
    section.locator("#profile-identity-form-title"),
    section.locator("#settings-favorites-title"),
    section.locator("[data-profile-media-panel='avatar'] h2"),
    section.locator("[data-profile-media-panel='banner'] h2"),
    connectionsHeading,
  ].map(async locator => (await locator.boundingBox())!.y));
  expect(sectionOrder).toEqual([...sectionOrder].sort((a, b) => a - b));
  expect(headingY).toBeCloseTo(1518, 0);
  expect(xTitleY).toBeCloseTo(1574, 0);
  expect(instagramTitleY).toBeCloseTo(1734, 0);
  expect((await xCard.getByRole("button").boundingBox())!.y).toBeCloseTo(1660, 0);
  expect((await instagramCard.getByRole("button").boundingBox())!.y).toBeCloseTo(1820, 0);
  expect((await xCard.boundingBox())!.y + (await xCard.boundingBox())!.height).toBeCloseTo(1713, 0);
  expect((await instagramCard.boundingBox())!.y + (await instagramCard.boundingBox())!.height).toBeCloseTo(1873, 0);

  if (locale === "en") await page.screenshot({ path: "../artifacts/visual-audit-20261129/mobile-settings-connections/profile-mobile-en-393x1950.png" });

  await addLink.click();
  const input = instagramCard.getByLabel(/instagram url/i);
  await input.fill("https://instagram.com/emma");
  await section.locator('form[aria-labelledby="social-links-settings"]').getByRole("button", { name: locale === "uk" ? "Зберегти" : "Save", exact: true }).click();
  await expect(instagramCard.getByRole("button", { name: locale === "uk" ? /змінити посилання/i : /edit link/i })).toBeVisible();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toContainEqual({ platform: "instagram", url: "https://instagram.com/emma" });

  await page.reload();
  await expect(page.locator("main")).toHaveAttribute("aria-busy", "false");
  await instagramCard.getByRole("button", { name: locale === "uk" ? /змінити посилання/i : /edit link/i }).click();
  await expect(instagramCard.getByLabel(/instagram url/i)).toHaveValue("https://instagram.com/emma");

  for (const width of [320, 393, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

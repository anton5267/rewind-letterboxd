import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

function appApiPath(pathname: string) {
  const apiStart = pathname.indexOf("/api/");
  return apiStart < 0 ? "" : pathname.slice(apiStart);
}

test("admin all reported comments matches the three-card Figma page and pagination", async ({ context, page }) => {
  await installHostedAuthFixture(context);
  await seedHostedAuthSession(context);
  const adminAvatar = "https://fixtures.example.test/admin-review-receipt-avatar.png";
  const admin = { id: 960101, username: "lola-james", displayName: "Lola James", role: "ADMIN", avatarUrl: adminAvatar };
  const sourceComments = [
    { relatedTitle: "Inception", username: "Best_Prices_4U", content: "WATCH FREE MOVIES IN 4K HERE!!! NO REGISTRATION! CLICK THE LINK IN MY BIO FOR EXCLUSIVE ACCESS AND REWARDS!!! 🔞🎁", reportReason: "SPAM" },
    { relatedTitle: "Basic Instinct", username: "Dark_Knight_X", content: "This scene is so [censored] hot. I want to see more of her [censored] and detailed [censored] in high resolution.", reportReason: "INAPPROPRIATE_CONTENT" },
    { relatedTitle: "The Marvels", username: "Hater_88", content: "The lead actress is absolutely pathetic and ugly. Anyone who likes this trash movie is a brainless idiot. Delete.", reportReason: "BULLYING" },
  ];
  const comments = Array.from({ length: 4 }, (_, index) => ({
    id: 960110 + index, reviewId: index + 1, listId: null, userId: 960120 + index,
    username: sourceComments[index]?.username ?? "cinemafan",
    email: `comment${index}@example.invalid`, content: sourceComments[index]?.content ?? "Fixture comment for pagination.", isHidden: false,
    moderatedReason: null, moderatedAt: null, createdAt: "2025-12-12T00:00:00Z",
    reportId: 961110 + index, reportReason: sourceComments[index]?.reportReason ?? "SPAM",
    reportCreatedAt: "2025-12-12T00:00:00Z", relatedTitle: sourceComments[index]?.relatedTitle ?? "Past Lives",
    parentLikesCount: 22, parentRepliesCount: 7,
  }));
  await page.route(url => appApiPath(url.pathname) !== "", async route => {
    const pathname = appApiPath(new URL(route.request().url()).pathname);
    if (pathname === "/api/users/me") return route.fulfill({ json: admin });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "reported-comments-e2e" } });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/admin/reported-comments") return route.fulfill({ json: { content: comments, totalPages: 1, totalElements: comments.length, number: 0, size: 50 } });
    if (/^\/api\/admin\/comments\/\d+\/history$/.test(pathname)) return route.fulfill({ json: [] });
    return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0, size: 50 } });
  });
  await page.route(adminAvatar, route => route.fulfill({ path: resolve(process.cwd(), "tests/e2e/fixtures/admin-review-receipt-avatar.png") }));

  await page.setViewportSize({ width: 1440, height: 2855 });
  await page.goto("/en/admin?view=reported-comments");
  await expect(page.getByRole("heading", { name: "Lola James" })).toBeVisible();
  await expect.poll(() => page.locator(`img[src="${adminAvatar}"]`).evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const section = page.getByRole("region", { name: "All Reported Comments" });
  await expect(section.getByRole("article")).toHaveCount(3);
  await expect(section.getByText("Inception")).toBeVisible();
  await expect(section.getByText("Best_Prices_4U")).toBeVisible();
  await expect(section.getByText("Spam")).toBeVisible();
  await expect(section.getByText("Basic Instinct")).toBeVisible();
  await expect(section.getByText("The Marvels")).toBeVisible();
  await expect(section.getByText(sourceComments[1].content)).toBeVisible();
  await expect(section.getByText(sourceComments[2].content)).toBeVisible();
  await expect(section.getByText("12.12.2025", { exact: true })).toHaveCount(3);
  const cards = section.getByRole("article");
  const first = await cards.nth(0).boundingBox();
  const second = await cards.nth(1).boundingBox();
  const third = await cards.nth(2).boundingBox();
  expect(first?.x).toBe(120);
  expect(first?.y).toBeCloseTo(1219, 0);
  expect(first?.height).toBe(288);
  expect(second?.y).toBeCloseTo(1592, 0);
  expect(second?.height).toBe(288);
  expect(third?.y).toBeCloseTo(1965, 0);
  await page.screenshot({ path: resolve(process.cwd(), "../artifacts/visual-audit-20261124/admin-moderation/rewind-reported-comments-en-desktop-1440x2855.png"), fullPage: false });
  await section.getByRole("button", { name: "Next" }).click();
  await expect(section.getByRole("article")).toHaveCount(1);
  await expect(section.getByText("Past Lives")).toBeVisible();
  await section.getByRole("link", { name: "Edit Comment" }).click();
  await expect(page.getByRole("region", { name: "Edit Reported Comment" })).toBeVisible();

  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/admin?view=reported-comments");
  await expect(page.getByRole("region", { name: "All Reported Comments" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
  await page.goto("/uk/admin?view=reported-comments");
  const ukrainianSection = page.getByRole("region", { name: "Усі скарги на коментарі" });
  await expect(ukrainianSection.getByText("12.12.2025", { exact: true })).toHaveCount(3);
});

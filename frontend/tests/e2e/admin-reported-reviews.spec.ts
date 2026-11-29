import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

function appApiPath(pathname: string) {
  const apiStart = pathname.indexOf("/api/");
  return apiStart < 0 ? "" : pathname.slice(apiStart);
}

test("admin all reported reviews matches the three-card Figma page and pagination", async ({ context, page }) => {
  await installHostedAuthFixture(context);
  await seedHostedAuthSession(context);
  const adminAvatar = "https://fixtures.example.test/admin-review-receipt-avatar.png";
  const admin = { id: 960001, username: "lola-james", displayName: "Lola James", role: "ADMIN", avatarUrl: adminAvatar };
  const sourceReviews = [
    {
      movieTitle: "Dune: Part Two", username: "PixelRogue", content: "An absolute cinematic masterpiece that everyone needs to experience in IMAX. The visuals, the sound design, the pacing — everything works flawlessly. I honestly can’t imagine watching this anywhere else. If you truly love cinema, this is the kind of film you should be supporting on the biggest screen possible, preferably with premium seating and the full surround experience.",
      createdAt: "2025-03-21T00:00:00Z", reportReason: "SPAM", reportCreatedAt: "2025-03-21T00:00:00Z", likesCount: 2, commentsCount: 1,
    },
    {
      movieTitle: "Poor Things", username: "Midnight", content: "This movie doesn't just push boundaries — it drags them through the dirt. The obsession with shock value, body exposure, and uncomfortable intimacy feels excessive and indulgent. At times it feels less like storytelling and more like watching someone dare the audience to look away, which crosses from provocative into straight-up disturbing.",
      createdAt: "2025-11-05T00:00:00Z", reportReason: "INAPPROPRIATE_CONTENT", reportCreatedAt: "2025-11-05T00:00:00Z", likesCount: 0, commentsCount: 0,
    },
    {
      movieTitle: "The Marvels", username: "RealTalker89", content: "Anyone who genuinely enjoyed this film must have incredibly low standards. The performances are flat, the humor is painfully forced, and defending it honestly feels embarrassing. It's hard to take fans of this movie seriously when they praise something that so clearly lacks effort or coherence.",
      createdAt: "2025-06-17T00:00:00Z", reportReason: "BULLYING", reportCreatedAt: "2025-06-17T00:00:00Z", likesCount: 0, commentsCount: 0,
    },
  ];
  const reviews = Array.from({ length: 4 }, (_, index) => ({
    id: 960010 + index, movieId: index + 1, movieTitle: sourceReviews[index]?.movieTitle ?? "Past Lives",
    userId: 960020 + index, username: sourceReviews[index]?.username ?? "cinemafan", email: `review${index}@example.invalid`,
    content: sourceReviews[index]?.content ?? "Fixture review for pagination.",
    rating: 1, isHidden: false, moderatedReason: null, moderatedAt: null, createdAt: sourceReviews[index]?.createdAt ?? "2026-01-04T00:00:00Z",
    reportId: 961010 + index, reportReason: sourceReviews[index]?.reportReason ?? "SPAM", reportCreatedAt: sourceReviews[index]?.reportCreatedAt ?? "2026-01-14T00:00:00Z", likesCount: sourceReviews[index]?.likesCount ?? 0, commentsCount: sourceReviews[index]?.commentsCount ?? 0,
  }));
  await page.route(url => appApiPath(url.pathname) !== "", async route => {
    const pathname = appApiPath(new URL(route.request().url()).pathname);
    if (pathname === "/api/users/me") return route.fulfill({ json: admin });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "reported-reviews-e2e" } });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/admin/reported-reviews") return route.fulfill({ json: { content: reviews, totalPages: 1, totalElements: reviews.length, number: 0, size: 50 } });
    if (/^\/api\/admin\/reviews\/\d+\/history$/.test(pathname)) return route.fulfill({ json: [] });
    return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0, size: 50 } });
  });
  await page.route(adminAvatar, route => route.fulfill({ path: resolve(process.cwd(), "tests/e2e/fixtures/admin-review-receipt-avatar.png") }));

  await page.setViewportSize({ width: 1440, height: 3217 });
  await page.goto("/en/admin?view=reported-reviews");
  await expect(page.getByRole("heading", { name: "Lola James" })).toBeVisible();
  await expect.poll(() => page.locator(`img[src="${adminAvatar}"]`).evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const section = page.getByRole("region", { name: "All Reported Reviews" });
  await expect(section.getByRole("article")).toHaveCount(3);
  await expect(section.getByText("Dune: Part Two")).toBeVisible();
  await expect(section.getByText("PixelRogue")).toBeVisible();
  await expect(section.getByText("Spam")).toBeVisible();
  await expect(section.getByText("21.03.2025", { exact: true })).toBeVisible();
  await expect(section.getByText("05.11.2025", { exact: true })).toBeVisible();
  await expect(section.getByText("17.06.2025", { exact: true })).toBeVisible();
  await expect(section.getByText("Poor Things")).toBeVisible();
  await expect(section.getByText("The Marvels")).toBeVisible();
  await expect(section.getByText(sourceReviews[1].content)).toBeVisible();
  await expect(section.getByText(sourceReviews[2].content)).toBeVisible();
  const cards = section.getByRole("article");
  const first = await cards.nth(0).boundingBox();
  const second = await cards.nth(1).boundingBox();
  const third = await cards.nth(2).boundingBox();
  expect(first?.x).toBe(120);
  expect(first?.y).toBeCloseTo(1219, 0);
  expect(first?.height).toBe(429);
  expect(second?.y).toBeCloseTo(1732, 0);
  expect(second?.height).toBe(401);
  expect(third?.y).toBeCloseTo(2277, 0);
  await page.screenshot({ path: resolve(process.cwd(), "../artifacts/visual-audit-20261124/admin-moderation/rewind-reported-reviews-en-desktop-1440x3217.png"), fullPage: false });
  await section.getByRole("button", { name: "Next" }).click();
  await expect(section.getByRole("article")).toHaveCount(1);
  await expect(section.getByText("Past Lives")).toBeVisible();
  await section.getByRole("link", { name: "Edit Review" }).click();
  await expect(page.getByRole("region", { name: "Edit Reported Review" })).toBeVisible();

  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/en/admin?view=reported-reviews");
  await expect(page.getByRole("region", { name: "All Reported Reviews" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
  await page.goto("/uk/admin?view=reported-reviews");
  const ukrainianSection = page.getByRole("region", { name: "Усі скарги на огляди" });
  await expect(ukrainianSection.getByText("21.03.2025", { exact: true })).toBeVisible();
});

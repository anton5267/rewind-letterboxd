import { expect, test } from "@playwright/test";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

const reviewId = 99203;
const notificationId = 99201;

for (const locale of ["uk", "en"] as const) {
  test(`notification links preserve read state and the source page in ${locale}`, async ({ context, page }) => {
    await installHostedAuthFixture(context);
    await seedHostedAuthSession(context, "fixture-access-7");
    const pageErrors: string[] = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    const user = { id: 99200, username: "notification-reader", role: "USER", displayName: "Notification Reader" };
    const item = {
      id: notificationId, type: "REVIEW_LIKED", createdAt: "2026-11-03T12:00:00Z", readAt: null,
      actor: { id: 99202, username: "review-author", displayName: "Review Author", avatarUrl: null },
      relatedUserId: null, reviewId,
    };
    let readRequests = 0;
    let reviewUnavailable = false;
    let profileUnavailable = false;

    await page.route(url => appApiPath(url.pathname) !== "", route => {
      const request = route.request();
      const url = new URL(request.url());
      const pathname = appApiPath(url.pathname);
      const { searchParams } = url;
      if (pathname === "/api/users/me") return route.fulfill({ json: user });
      if (pathname === "/api/users/99202/profile") {
        return profileUnavailable ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: {
          ...item.actor, hq: false, ratingDistribution: [], socialLinks: [], lists: [], recentReviews: [],
          stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
        } });
      }
      if (pathname.startsWith("/api/users/99202/")) {
        return route.fulfill({ json: { content: [], number: 0, totalPages: 0, totalElements: 0 } });
      }
      if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "notification-review-link" } });
      if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
      if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: readRequests ? 0 : 1 } });
      if (pathname === "/api/notifications/stream") return route.abort();
      if (pathname === "/api/notifications/preferences") return route.fulfill({ json: { followsEnabled: true, reviewLikesEnabled: true } });
      if (pathname === "/api/notifications" && request.method() === "GET") {
        const number = Number(searchParams.get("page") ?? 0);
        const entry = number === 1 ? { ...item, readAt: readRequests ? "2026-11-03T12:01:00Z" : null }
          : { ...item, id: notificationId + 10, reviewId: null, type: "FOLLOW", readAt: "2026-11-03T12:01:00Z" };
        return route.fulfill({ json: { content: [entry], number, totalPages: 2, totalElements: 21, size: 20 } });
      }
      if (pathname === `/api/notifications/${notificationId}/read` && request.method() === "POST") {
        readRequests += 1;
        return route.fulfill({ status: 204, body: "" });
      }
      if (pathname === `/api/reviews/${reviewId}`) return reviewUnavailable ? route.fulfill({ status: 404 }) : route.fulfill({ json: {
        id: reviewId, content: "The review linked from the notification.", rating: 4, createdAt: "2026-11-03T11:00:00Z",
        author: { id: 99202, username: "review-author", displayName: "Review Author", avatarUrl: null },
        movie: { id: 99204, title: "Linked film", releaseDate: "2020-01-01", durationMinutes: 120, ageRating: null, photoUrl: null, backdropUrl: null, trailerUrl: null },
        likes: 1, likedBy: [],
      } });
      if (pathname === `/api/reviews/${reviewId}/like-status`) return route.fulfill({ json: { liked: false, likes: 1 } });
      return route.fulfill({ status: 404, json: {} });
    });

    await page.goto(`/${locale}/notifications`);
    const pagination = page.getByRole("navigation", { name: locale === "uk" ? "Сторінки сповіщень" : "Notification pages" });
    await pagination.getByRole("button", { name: locale === "uk" ? "Далі" : "Next", exact: true }).click();
    const expectedLinkName = locale === "uk" ? "вподобав(-ла) ваш огляд" : "liked your review";
    const reviewLink = page.getByRole("link", { name: expectedLinkName, exact: true });
    const actorLink = page.getByRole("link", { name: "Review Author", exact: true });
    const returnLink = page.getByRole("main").getByRole("link", { name: locale === "uk" ? "Назад до сповіщень" : "Back to notifications", exact: true });
    await expect(actorLink).toHaveAttribute("href", `/${locale}/users/99202`);

    const readResponse = page.waitForResponse(response => response.url().endsWith(`/api/notifications/${notificationId}/read`));
    await reviewLink.click();
    expect((await readResponse).status()).toBe(204);
    await expect(page).toHaveURL(new RegExp(`/${locale}/reviews/${reviewId}(?:\\?|$)`));
    await expect(page.getByText("The review linked from the notification.", { exact: true })).toBeVisible();
    await page.goBack();
    await expect(reviewLink).toBeVisible();
    await expect(page).toHaveURL(`/${locale}/notifications?page=2`);
    await expect(reviewLink).toHaveAttribute("href", `/${locale}/reviews/${reviewId}?from=notifications&page=2`);
    await page.setViewportSize({ width: 393, height: 852 });
    await reviewLink.click();
    await page.getByRole("link", { name: locale === "uk" ? "Назад до сповіщень" : "Back to notifications", exact: true }).click();
    await expect(page).toHaveURL(`/${locale}/notifications?page=2`);
    await expect(reviewLink).toBeVisible();
    reviewUnavailable = true;
    if (locale === "en") await page.setViewportSize({ width: 1440, height: 900 });
    await reviewLink.click();
    await expect(page.getByRole("heading", { name: locale === "uk" ? "Огляд недоступний" : "Review unavailable", exact: true })).toBeVisible();
    await page.getByRole("link", { name: locale === "uk" ? "Назад до сповіщень" : "Back to notifications", exact: true }).click();
    await expect(page).toHaveURL(`/${locale}/notifications?page=2`);
    await expect(reviewLink).toBeVisible();
    await page.goto(`/${locale}/notifications?page=99`);
    await expect(page).toHaveURL(`/${locale}/notifications?page=2`);
    await expect(reviewLink).toBeVisible();
    await actorLink.click();
    await expect(page.getByRole("heading", { name: "Review Author", level: 1, exact: true })).toBeVisible();
    await expect(returnLink).toHaveAttribute("href", `/${locale}/notifications?page=2`);
    await returnLink.click();
    await expect(page).toHaveURL(`/${locale}/notifications?page=2`);

    profileUnavailable = true;
    await actorLink.click();
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await returnLink.click();
    await expect(page).toHaveURL(`/${locale}/notifications?page=2`);
    await expect(reviewLink).toBeVisible();
    expect(readRequests).toBe(1);
    expect(pageErrors).toEqual([]);
  });
}

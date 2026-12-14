import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

const reviewId = 940111;
const review = {
  id: reviewId, content: "A review by another member", rating: 4, createdAt: "2026-11-14T00:00:00Z",
  author: { id: 940112, username: "review-author", displayName: null, avatarUrl: null },
  movie: { id: 940113, title: "Test film", releaseDate: "2024-01-01", durationMinutes: 100, ageRating: null, photoUrl: null, backdropUrl: null, trailerUrl: null },
  likes: 0, likedBy: [],
};
const labels = {
  uk: { options: "Додаткові дії", reason: "Причина скарги", submit: "Надіслати скаргу", retry: "Спробувати ще", done: "Готово", result: "Скаргу надіслано." },
  en: { options: "Report review", reason: "Report reason", submit: "Submit report", retry: "Retry", done: "Done", result: "Review reported." },
};

for (const locale of ["uk", "en"] as const) for (const uncertain of [false, true]) {
  test(`review report keeps keyboard focus through failure and retry in ${locale}${uncertain ? " with uncertain status" : ""}`, async ({ context, page }) => {
    const submitted: string[] = [];
    let checks = 0;
    let release = () => {};
    const firstCheck = new Promise<void>(resolve => { release = resolve; });
    await installHostedAuthFixture(context);
    await seedHostedAuthSession(context);
    await page.route(url => url.pathname.startsWith("/api/"), async route => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      if (pathname === "/api/users/me") return route.fulfill({ json: { id: 940110, username: "report-reader", role: "USER" } });
      if (pathname === `/api/reviews/${reviewId}`) return route.fulfill({ json: review });
      if (pathname === `/api/reviews/${reviewId}/like-status`) return route.fulfill({ json: { liked: false, likes: 0 } });
      if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
      if (pathname === `/api/reviews/${reviewId}/report`) {
        if (request.method() === "GET") {
          if (++checks === 1 && uncertain) {
            await firstCheck;
            return route.fulfill({ json: {} });
          }
          if (uncertain && submitted.length) {
            return route.fulfill({ json: { reported: true, report: { id: 951001, reason: submitted[0] } } });
          }
          return route.fulfill({ json: { reported: false, report: null } });
        }
        const { reason } = request.postDataJSON();
        submitted.push(reason);
        if (uncertain) return route.fulfill({ json: {} });
        if (submitted.length === 1) return route.fulfill({ status: 503, json: { message: "Temporarily unavailable" } });
        return route.fulfill({ json: { id: 951001, reason, createdAt: "2026-11-14T00:00:00Z" } });
      }
      return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
    });

    await page.setViewportSize({ width: locale === "uk" ? 393 : 1440, height: 852 });
    await page.goto(`/${locale}/reviews/${reviewId}/`);
    const copy = labels[locale];
    const options = page.getByRole("button", { name: copy.options, exact: true });
    await options.press("Enter");
    const dialog = page.getByRole("dialog");
    const reason = dialog.getByLabel(copy.reason);
    const submit = dialog.getByRole("button", { name: copy.submit, exact: true });
    const retry = dialog.getByRole("alert").getByRole("button", { name: copy.retry, exact: true });
    if (uncertain) {
      try {
        await expect.poll(() => checks).toBe(1);
        await expect(reason).toHaveCount(0);
        await expect(submit).toHaveCount(0);
      } finally { release(); }
      await expect(retry).toBeVisible();
      await expect(submit).toHaveCount(0);
      await retry.press("Enter");
    }
    await expect(reason).toBeVisible();
    if (locale === "en") {
      await page.keyboard.press("Tab");
      await expect(reason).toBeFocused();
    }
    await reason.selectOption("BULLYING");
    await submit.press("Enter");

    await expect(retry).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(retry).toBeFocused();
    await page.keyboard.press("Enter");
    if (!uncertain) {
      await expect(reason).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(reason).toBeFocused();
      await expect(reason).toHaveValue("BULLYING");
      await submit.press("Enter");
    }
    await expect(dialog.getByRole("status").filter({ hasText: copy.result })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: copy.done, exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(options).toBeFocused();
    expect(submitted).toEqual(uncertain ? ["BULLYING"] : ["BULLYING", "BULLYING"]);
    expect(checks).toBe(uncertain ? 3 : 2);
  });
}

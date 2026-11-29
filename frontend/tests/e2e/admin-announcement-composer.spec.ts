import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, signInHostedFixture } from "./fixtures/hosted-auth";

test("admin announcement requires confirmation and records the bilingual copy", async ({ page, context }) => {
  page.on("pageerror", error => console.error("announcement fixture page error:", error.message));
  await installHostedAuthFixture(context);
  let sendCount = 0;
  let sentBody: Record<string, unknown> | null = null;
  await page.route(url => new URL(url).pathname.startsWith("/api/"), async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") {
      return route.fulfill({ json: { id: 3, username: "fixture-admin", role: "ADMIN", isActive: true } });
    }
    if (url.pathname === "/api/admin/activity") {
      return route.fulfill({ json: { users: [], metrics: { averageWatched: 0, averageReviews: 0, averageAllLists: 0, averageCustomLists: 0, averageSessionMinutes: null, averageWatchlist: 0 } } });
    }
    if (url.pathname === "/api/admin/notifications") {
      return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
    }
    if (url.pathname === "/api/admin/announcements/audience-count") {
      return route.fulfill({ json: { count: 2 } });
    }
    if (url.pathname === "/api/admin/announcements" && route.request().method() === "POST") {
      sendCount += 1;
      sentBody = route.request().postDataJSON();
      return route.fulfill({ json: { campaignId: 901, deliveredCount: 2 } });
    }
    return route.fulfill({ status: 404, json: { message: "Unexpected API request in this isolated fixture" } });
  });

  await signInHostedFixture(page, "uk");
  await page.goto("/uk/admin?view=logs");
  const form = page.locator("form").filter({ has: page.getByLabel("Тип оголошення") });
  await expect(form.getByText("Отримувачі: 2 активних користувачів.", { exact: false })).toBeVisible();
  await form.getByLabel("Заголовок · Українською").fill("Нова функція");
  await form.getByLabel("Текст повідомлення · Українською").fill("Тепер можна зберігати добірки.");
  await form.getByLabel("Заголовок · In English").fill("New feature");
  await form.getByLabel("Текст повідомлення · In English").fill("You can now save collections.");

  let confirmCount = 0;
  page.on("dialog", async dialog => {
    confirmCount += 1;
    await dialog.dismiss();
  });
  await form.getByRole("button", { name: "Перевірити й надіслати" }).click();
  await expect.poll(() => confirmCount).toBe(1);
  expect(sendCount).toBe(0);

  page.removeAllListeners("dialog");
  page.on("dialog", async dialog => { await dialog.accept(); });
  await form.getByRole("button", { name: "Перевірити й надіслати" }).click();
  await expect(form.getByRole("status")).toHaveText("Надіслано користувачам: 2.");
  expect(sendCount).toBe(1);
  expect(sentBody).toMatchObject({
    kind: "FEATURES",
    titleUk: "Нова функція",
    bodyUk: "Тепер можна зберігати добірки.",
    titleEn: "New feature",
    bodyEn: "You can now save collections.",
  });
  expect(sentBody?.idempotencyKey).toEqual(expect.any(String));
});

test("announcement inbox renders the recipient's selected language", async ({ page, context }) => {
  await installHostedAuthFixture(context);
  await page.route(url => new URL(url).pathname.startsWith("/api/"), async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") {
      return route.fulfill({ json: { id: 7, username: "fixture-reader", role: "USER", isActive: true } });
    }
    if (url.pathname === "/api/notifications/preferences") {
      return route.fulfill({ json: { followsEnabled: true, reviewLikesEnabled: true } });
    }
    if (url.pathname === "/api/notifications/unread-count") {
      return route.fulfill({ json: { count: 1 } });
    }
    if (url.pathname === "/api/notifications") {
      return route.fulfill({ json: {
        content: [{
          id: 901, type: "ANNOUNCEMENT", createdAt: "2026-11-29T12:00:00Z", readAt: null,
          actor: null, relatedUserId: null, reviewId: null,
          announcement: {
            kind: "FEATURES", titleUk: "Нова функція", bodyUk: "Тепер можна зберігати добірки.",
            titleEn: "New feature", bodyEn: "You can now save collections.",
          },
        }], totalPages: 1, totalElements: 1,
      } });
    }
    return route.fulfill({ status: 404, json: { message: "Unexpected API request in this isolated fixture" } });
  });

  await signInHostedFixture(page, "uk");
  await page.goto("/uk/notifications");
  await expect(page.getByText("Нова функція", { exact: true })).toBeVisible();
  await expect(page.getByText("Тепер можна зберігати добірки.", { exact: true })).toBeVisible();
  await page.goto("/en/notifications");
  await expect(page.getByText("New feature", { exact: true })).toBeVisible();
  await expect(page.getByText("You can now save collections.", { exact: true })).toBeVisible();
});

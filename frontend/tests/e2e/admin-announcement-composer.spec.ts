import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, signInHostedFixture } from "./fixtures/hosted-auth";

function apiPathFromUrl(value: string) {
  const pathname = new URL(value).pathname;
  const index = pathname.lastIndexOf("/api/");
  if (index < 0 || pathname.slice(0, index).endsWith("/src")) return null;
  return pathname.slice(index);
}

test("admin announcement requires confirmation and records the bilingual copy", async ({ page, context }) => {
  page.on("pageerror", error => console.error("announcement fixture page error:", error.message));
  await installHostedAuthFixture(context);
  let sendCount = 0;
  let sentBody: Record<string, unknown> | null = null;
  await page.route(url => apiPathFromUrl(url) !== null, async route => {
    const pathname = apiPathFromUrl(route.request().url())!;
    if (pathname === "/api/users/me") {
      return route.fulfill({ json: { id: 3, username: "fixture-admin", role: "ADMIN", isActive: true } });
    }
    if (pathname === "/api/admin/activity") {
      return route.fulfill({ json: { users: [], metrics: { averageWatched: 0, averageReviews: 0, averageAllLists: 0, averageCustomLists: 0, averageSessionMinutes: null, averageWatchlist: 0 } } });
    }
    if (pathname === "/api/admin/notifications") {
      return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
    }
    if (pathname === "/api/admin/announcements/audience-count") {
      return route.fulfill({ json: { count: 2 } });
    }
    if (pathname === "/api/admin/announcements" && route.request().method() === "POST") {
      sendCount += 1;
      sentBody = route.request().postDataJSON();
      return route.fulfill({ json: { campaignId: 901, deliveredCount: 2 } });
    }
    return route.fulfill({ status: 404, json: { message: "Unexpected API request in this isolated fixture" } });
  });

  await signInHostedFixture(page, "uk");
  await page.goto("/uk/admin?view=logs");
  await expect(page.getByRole("button", { name: "Повідомити про нові функції" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Повідомити про оновлення" })).toBeVisible();
  await expect(page.getByLabel("Тип оголошення")).toHaveCount(0);
  const openFeatures = page.getByRole("button", { name: "Повідомити про нові функції" });
  await openFeatures.click();
  await expect(page.getByLabel("Тип оголошення")).toBeFocused();
  await page.getByRole("button", { name: "Скасувати" }).click();
  await expect(openFeatures).toBeFocused();
  await openFeatures.click();
  const form = page.locator("form").filter({ has: page.getByLabel("Тип оголошення") });
  await expect(form.getByLabel("Тип оголошення")).toHaveValue("FEATURES");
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
  await page.route(url => apiPathFromUrl(url) !== null, async route => {
    const pathname = apiPathFromUrl(route.request().url())!;
    if (pathname === "/api/users/me") {
      return route.fulfill({ json: { id: 7, username: "fixture-reader", role: "USER", isActive: true } });
    }
    if (pathname === "/api/notifications/preferences") {
      return route.fulfill({ json: { followsEnabled: true, reviewLikesEnabled: true } });
    }
    if (pathname === "/api/notifications/unread-count") {
      return route.fulfill({ json: { count: 1 } });
    }
    if (pathname === "/api/notifications") {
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

test("English admin can send an Updates campaign at the copy length limits", async ({ page, context }) => {
  await installHostedAuthFixture(context);
  let sentBody: Record<string, unknown> | null = null;
  await page.route(url => apiPathFromUrl(url) !== null, async route => {
    const pathname = apiPathFromUrl(route.request().url())!;
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 3, username: "fixture-admin", role: "ADMIN", isActive: true } });
    if (pathname === "/api/admin/activity") return route.fulfill({ json: { users: [], metrics: { averageWatched: 0, averageReviews: 0, averageAllLists: 0, averageCustomLists: 0, averageSessionMinutes: null, averageWatchlist: 0 } } });
    if (pathname === "/api/admin/notifications") return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
    if (pathname === "/api/admin/announcements/audience-count") return route.fulfill({ json: { count: 2 } });
    if (pathname === "/api/admin/announcements" && route.request().method() === "POST") {
      sentBody = route.request().postDataJSON();
      return route.fulfill({ json: { campaignId: 902, deliveredCount: 2 } });
    }
    return route.fulfill({ status: 404, json: { message: "Unexpected API request in this isolated fixture" } });
  });

  await signInHostedFixture(page, "en");
  await page.goto("/en/admin?view=logs");
  await page.getByRole("button", { name: "Notify Users About New Updates" }).click();
  const form = page.locator("form").filter({ has: page.getByLabel("Campaign") });
  await expect(form.getByLabel("Campaign")).toHaveValue("UPDATES");
  await expect(form.getByText("Recipients: 2 active users.", { exact: false })).toBeVisible();
  await form.getByLabel("Campaign").selectOption("UPDATES");
  const titleUk = "У".repeat(120);
  const bodyUk = "А".repeat(1000);
  const titleEn = "U".repeat(120);
  const bodyEn = "A".repeat(1000);
  await form.getByLabel("Title · Українською").fill(titleUk);
  await form.getByLabel("Message · Українською").fill(bodyUk);
  await form.getByLabel("Title · In English").fill(titleEn);
  await form.getByLabel("Message · In English").fill(bodyEn);
  page.on("dialog", dialog => dialog.accept());
  await form.getByRole("button", { name: "Review and send" }).click();

  await expect(form.getByRole("status")).toHaveText("Sent to 2 users.");
  expect(sentBody).toMatchObject({ kind: "UPDATES", titleUk, bodyUk, titleEn, bodyEn });
  expect(sentBody?.idempotencyKey).toEqual(expect.any(String));
});

test("announcement cancellation sends nothing and a failed delivery retries once with the same key", async ({ page, context }) => {
  await installHostedAuthFixture(context);
  let sendCount = 0;
  const idempotencyKeys: string[] = [];
  let releaseRetry: (() => void) | undefined;
  await page.route(url => apiPathFromUrl(url) !== null, async route => {
    const pathname = apiPathFromUrl(route.request().url())!;
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 3, username: "fixture-admin", role: "ADMIN", isActive: true } });
    if (pathname === "/api/admin/activity") return route.fulfill({ json: { users: [], metrics: { averageWatched: 0, averageReviews: 0, averageAllLists: 0, averageCustomLists: 0, averageSessionMinutes: null, averageWatchlist: 0 } } });
    if (pathname === "/api/admin/notifications") return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
    if (pathname === "/api/admin/announcements/audience-count") return route.fulfill({ json: { count: 2 } });
    if (pathname === "/api/admin/announcements" && route.request().method() === "POST") {
      sendCount += 1;
      idempotencyKeys.push(route.request().postDataJSON().idempotencyKey);
      if (sendCount === 1) return route.fulfill({ status: 503, json: { message: "Temporary failure" } });
      await new Promise<void>(resolve => { releaseRetry = resolve; });
      return route.fulfill({ json: { campaignId: 903, deliveredCount: 2 } });
    }
    return route.fulfill({ status: 404, json: { message: "Unexpected API request in this isolated fixture" } });
  });

  await signInHostedFixture(page, "uk");
  await page.goto("/uk/admin?view=logs");
  await page.getByRole("button", { name: "Повідомити про оновлення" }).click();
  const form = page.locator("form").filter({ has: page.getByLabel("Тип оголошення") });
  await form.getByLabel("Заголовок · Українською").fill("   ");
  await expect(form.getByRole("button", { name: "Перевірити й надіслати" })).toBeDisabled();
  await form.getByLabel("Заголовок · Українською").fill("Оновлення");
  await form.getByLabel("Текст повідомлення · Українською").fill("Додали нові можливості.");
  await form.getByLabel("Заголовок · In English").fill("Updates");
  await form.getByLabel("Текст повідомлення · In English").fill("New features are ready.");
  let confirmCount = 0;
  page.on("dialog", async dialog => { confirmCount += 1; await dialog.dismiss(); });
  await form.getByRole("button", { name: "Перевірити й надіслати" }).click();
  await expect.poll(() => confirmCount).toBe(1);
  expect(sendCount).toBe(0);

  page.removeAllListeners("dialog");
  page.on("dialog", dialog => dialog.accept());
  await form.getByRole("button", { name: "Перевірити й надіслати" }).click();
  await expect(form.getByRole("alert")).toHaveText("Не вдалося надіслати оголошення. Спробуй ще раз.");
  expect(sendCount).toBe(1);
  await form.getByRole("button", { name: "Скасувати" }).click();
  await page.getByRole("button", { name: "Повідомити про оновлення" }).click();
  const reopenedForm = page.locator("form").filter({ has: page.getByLabel("Тип оголошення") });
  await reopenedForm.getByLabel("Заголовок · Українською").fill("Оновлення");
  await reopenedForm.getByLabel("Текст повідомлення · Українською").fill("Додали нові можливості.");
  await reopenedForm.getByLabel("Заголовок · In English").fill("Updates");
  await reopenedForm.getByLabel("Текст повідомлення · In English").fill("New features are ready.");
  await reopenedForm.getByRole("button", { name: "Перевірити й надіслати" }).click();
  await expect.poll(() => sendCount).toBe(2);
  await expect(reopenedForm).toHaveAttribute("aria-busy", "true");
  const submit = reopenedForm.getByRole("button", { name: "Надсилаю…" });
  await expect(submit).toBeDisabled();
  const cancel = reopenedForm.getByRole("button", { name: "Скасувати" });
  await expect(cancel).toBeDisabled();
  await expect(cancel).toHaveCSS("cursor", "not-allowed");
  const cancelBackground = await cancel.evaluate(element => getComputedStyle(element).backgroundColor);
  await cancel.hover();
  await expect(cancel).toHaveCSS("background-color", cancelBackground);
  await reopenedForm.evaluate(element => element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  await expect.poll(() => sendCount).toBe(2);
  expect(idempotencyKeys[0]).toEqual(idempotencyKeys[1]);

  releaseRetry?.();
  await expect(reopenedForm.getByRole("status")).toHaveText("Надіслано користувачам: 2.");
});

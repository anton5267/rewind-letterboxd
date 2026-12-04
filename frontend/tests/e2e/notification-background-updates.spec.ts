import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { NotificationItem } from "../../src/api/notifications.api";
import { signInHostedFixture } from "./fixtures/hosted-auth";

type PollingWindow = Window & {
  tickNotificationPolling(): void;
  setNotificationVisibility(value: DocumentVisibilityState): void;
};

function notification(id: number, name: string): NotificationItem {
  return {
    id,
    type: "FOLLOW",
    createdAt: "2026-11-14T00:00:00Z",
    readAt: null,
    actor: {
      id: id + 100,
      username: name.toLowerCase(),
      displayName: name,
      avatarUrl: null,
    },
    relatedUserId: id + 100,
    reviewId: null,
  };
}

async function fixture(context: BrowserContext) {
  const state = {
    items: [notification(1, "Alice")],
    unread: 1,
    feedRequests: 0,
    countRequests: 0,
    failFeed: false,
    failCount: false,
    failMark: false,
    hold: false,
    holdMark: false,
    actor: 7,
  };
  let release = () => {};
  let releaseMark = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const markGate = new Promise<void>((resolve) => {
    releaseMark = resolve;
  });
  await context.addInitScript(() => {
    let visibility: DocumentVisibilityState = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });
    const nativeInterval = window.setInterval.bind(window);
    const nativeClear = window.clearInterval.bind(window);
    const timers = new Map<number, () => void>();
    let nextTimer = 800000;
    window.setInterval =
      ((callback: TimerHandler, delay?: number, ...args: unknown[]) => {
        if (delay !== 15000 || typeof callback !== "function") {
          return nativeInterval(callback, delay, ...args);
        }
        const id = nextTimer++;
        timers.set(id, callback as () => void);
        return id;
      }) as typeof window.setInterval;
    window.clearInterval = (id) => {
      timers.delete(id ?? 0);
      nativeClear(id);
    };
    Object.assign(window, {
      tickNotificationPolling: () => timers.forEach((callback) => callback()),
      setNotificationVisibility: (value: DocumentVisibilityState) => {
        visibility = value;
        document.dispatchEvent(new Event("visibilitychange"));
      },
    });
  });
  await context.route(
    "**/auth/v1/**",
    (route) => route.fulfill({ status: 404, json: {} }),
  );
  await context.route(
    "**/auth/v1/logout**",
    (route) => route.fulfill({ status: 204, body: "" }),
  );
  const session = () => ({
    access_token: `fixture-access-${state.actor}`,
    refresh_token: `fixture-refresh-${state.actor}`,
    token_type: "bearer",
    expires_in: 3600,
    user: {
      id: `b1f5872a-148b-4878-8581-06b809b2992${state.actor}`,
      email: state.actor === 7 ? "fixture@example.invalid" : "next@example.invalid",
      aud: "authenticated",
      role: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: "2026-11-14T00:00:00Z",
    },
  });
  await context.route("**/auth/v1/token**", (route) => {
    state.actor = route.request().postDataJSON().email?.startsWith("next") ? 6 : 7;
    return route.fulfill({ json: session() });
  });
  await context.route("**/auth/v1/verify**", (route) => {
    state.actor = 6;
    return route.fulfill({ json: session() });
  });
  await context.route(
    (url) => url.pathname.startsWith("/api/") || url.pathname.includes("/functions/v1/rewind-api/api/"),
    async (route) => {
      const url = new URL(route.request().url());
      const apiPath = url.pathname.slice(url.pathname.indexOf("/api/"));
      if (apiPath === "/api/users/me") {
        return route.fulfill({
          json: {
            id: state.actor,
            username: `reader-${state.actor}`,
            role: "USER",
          },
        });
      }
      if (apiPath === "/api/notifications/preferences") {
        return route.fulfill({
          json: { followsEnabled: true, reviewLikesEnabled: true },
        });
      }
      if (apiPath === "/api/notifications/unread-count") {
        state.countRequests += 1;
        const count = state.actor === 7 ? state.unread : 0;
        if (state.hold) await gate;
        return state.failCount
          ? route.fulfill({ status: 503, json: {} })
          : route.fulfill({ json: { count } });
      }
      if (apiPath.endsWith("unread-count")) {
        return route.fulfill({
          json: { count: 0 },
        });
      }
      if (apiPath === "/api/notifications") {
        state.feedRequests += 1;
        const content = structuredClone(state.actor === 7 ? state.items : []);
        if (state.hold) await gate;
        return state.failFeed
          ? route.fulfill({ status: 503, json: {} })
          : route.fulfill({
            json: {
              content,
              totalPages: content.length ? 1 : 0,
              totalElements: content.length,
              number: 0,
            },
          });
      }
      if (apiPath === "/api/notifications/read-all") {
        if (state.holdMark) await markGate;
        state.items = state.items.map((item) => ({
          ...item,
          readAt: "2026-11-14T00:01:00Z",
        }));
        state.unread = 0;
        return route.fulfill({ status: 204, body: "" });
      }
      if (/^\/api\/notifications\/\d+\/read$/.test(apiPath)) {
        return state.failMark
          ? route.fulfill({ status: 503, json: {} })
          : route.fulfill({ status: 204, body: "" });
      }
      return route.fulfill({
        json: { content: [], totalPages: 0, totalElements: 0, number: 0 },
      });
    },
  );
  return { state, release, releaseMark };
}

async function openNotifications(page: Page, lang: "uk" | "en") {
  await page.goto(`/${lang}/login`);
  await page.getByLabel(lang === "uk" ? "Електронна пошта" : "Email", {
    exact: true,
  }).fill("fixture@example.invalid");
  await page.getByLabel(lang === "uk" ? "Пароль" : "Password", { exact: true })
    .fill("fixture-password-only");
  await page.getByRole("button", {
    name: lang === "uk" ? "Увійти" : "Log in",
    exact: true,
  }).click();
  await expect(page).toHaveURL(new RegExp(`/${lang}/films/?$`));
  await page.goto(`/${lang}/notifications`);
  await expect(page.locator("#notifications-title")).toHaveText(
    `${lang === "uk" ? "Сповіщення" : "Notifications"} (1)`,
  );
  await expect(page.getByRole("link", { name: "Alice", exact: true }))
    .toBeVisible();
}

const tick = (page: Page) =>
  page.evaluate(() => (window as PollingWindow).tickNotificationPolling());

for (const lang of ["uk", "en"] as const) {
  test(`notification action failure matches the mobile Figma card (${lang})`, async ({ context, page }) => {
    const { state } = await fixture(context);
    await page.setViewportSize({ width: 393, height: 852 });
    await openNotifications(page, lang);
    state.failMark = true;
    await page.locator("button[data-notification-mark-unread]").first().click();
    const actionAlert = page.getByRole("alert").filter({ hasText: lang === "uk" ? "Не вдалося змінити стан сповіщення." : "Could not update the notification state." });
    await expect(actionAlert).toBeVisible();
    await expect.poll(async () => actionAlert.boundingBox()).toMatchObject({ x: 12, y: 362, width: 369, height: lang === "uk" ? 116 : 72 });
    const retry = actionAlert.getByRole("button");
    await expect(retry).toHaveCSS("height", "44px");
    await expect.poll(async () => retry.boundingBox()).toMatchObject(lang === "uk"
      ? { x: 28, y: 420, width: 132, height: 44 }
      : { x: 252, y: 376, width: 81, height: 44 });
    const captureDirectory = resolve(process.cwd(), "../artifacts/visual-audit-20261124/notifications");
    await mkdir(captureDirectory, { recursive: true });
    await page.screenshot({ path: resolve(captureDirectory, `rewind-notification-action-error-${lang}-mobile-393.png`) });
  });
}

for (const lang of ["uk", "en"] as const) {
  test(`incoming notifications update the feed and unread heading in ${lang}`, async ({ context, page }) => {
    const { state } = await fixture(context);
    await openNotifications(page, lang);
    const preference = page.getByRole("checkbox").first();
    await preference.focus();
    state.items.unshift(notification(2, "Bob"));
    state.unread = 2;
    await tick(page);
    await expect(page.getByRole("link", { name: "Bob", exact: true }))
      .toBeVisible();
    await expect(page.locator("#notifications-title")).toHaveText(
      `${lang === "uk" ? "Сповіщення" : "Notifications"} (2)`,
    );
    await expect(preference).toBeFocused();
    state.items = [notification(3, "Carol"), {
      ...notification(1, "Alice"),
      readAt: "2026-11-14T00:01:00Z",
    }];
    state.unread = 1;
    await tick(page);
    await expect(page.getByRole("link", { name: "Carol", exact: true }))
      .toBeVisible();
    state.items = [notification(4, "Dave")];
    await tick(page);
    await expect(page.getByRole("link", { name: "Dave", exact: true }))
      .toBeVisible();
  });
}

test("notification polling pauses while hidden and resumes immediately", async ({ context, page }) => {
  const { state } = await fixture(context);
  await openNotifications(page, "en");
  await page.evaluate(() =>
    (window as PollingWindow).setNotificationVisibility("hidden")
  );
  const requests = state.feedRequests;
  state.items.unshift(notification(2, "Bob"));
  state.unread = 2;
  await tick(page);
  expect(state.feedRequests).toBe(requests);
  await page.evaluate(() =>
    (window as PollingWindow).setNotificationVisibility("visible")
  );
  await expect(page.getByRole("link", { name: "Bob", exact: true }))
    .toBeVisible();
  state.items.unshift(notification(3, "Carol"));
  state.unread = 3;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("link", { name: "Carol", exact: true }))
    .toBeVisible();
});

test("notification reconnect refreshes after an in-flight poll without waiting for another tick", async ({ context, page }) => {
  const { state, release } = await fixture(context);
  await openNotifications(page, "en");
  const requests = state.feedRequests;
  state.hold = true;
  try {
    await tick(page);
    await expect.poll(() => state.feedRequests).toBe(requests + 1);
    state.items = [notification(2, "Bob"), ...state.items];
    state.unread = 2;
    await page.evaluate(() => {
      window.dispatchEvent(new Event("online"));
      window.dispatchEvent(new Event("online"));
    });
    expect(state.feedRequests).toBe(requests + 1);
  } finally {
    state.hold = false;
    release();
  }
  await expect(page.getByRole("link", { name: "Bob", exact: true })).toBeVisible();
  await expect(page.locator("#notifications-title")).toHaveText("Notifications (2)");
  expect(state.feedRequests).toBe(requests + 2);
});

for (const lang of ["uk", "en"] as const) {
  test(`notification refresh failure matches the mobile Figma card and recovers (${lang})`, async ({ context, page }) => {
    const { state } = await fixture(context);
    await page.setViewportSize({ width: 393, height: 852 });
    await openNotifications(page, lang);
    state.failFeed = true;
    state.failCount = true;
    await tick(page);
    const alert = page.locator('[data-notification-retry="refresh"]');
    await expect(alert).toContainText(lang === "uk" ? "Не вдалося оновити сповіщення." : "Could not refresh notifications.");
    await expect.poll(async () => alert.boundingBox()).toMatchObject({ x: 12, y: 362, width: 369, height: lang === "uk" ? 116 : 72 });
    await expect(page.getByRole("link", { name: "Alice", exact: true })).toBeVisible();
    const retry = alert.getByRole("button");
    await expect.poll(async () => retry.boundingBox()).toMatchObject(lang === "uk"
      ? { x: 28, y: 420, width: 132, height: 44 }
      : { x: 252, y: 376, width: 81, height: 44 });
    const captureDirectory = resolve(process.cwd(), "../artifacts/visual-audit-20261124/notifications");
    await mkdir(captureDirectory, { recursive: true });
    await page.screenshot({ path: resolve(captureDirectory, `rewind-notification-refresh-error-${lang}-mobile-393.png`) });
    state.failFeed = false;
    state.failCount = false;
    state.items.unshift(notification(2, "Bob"));
    state.unread = 2;
    await retry.click();
    await expect(alert).toHaveCount(0);
    await expect(page.locator("#notifications-title")).toBeFocused();
    await expect(page.getByRole("link", { name: "Bob", exact: true })).toBeVisible();
  });
}

test("pending notification polls serialize and cannot undo marking all read", async ({ context, page }) => {
  const { state, release, releaseMark } = await fixture(context);
  await openNotifications(page, "en");
  const previous = state.feedRequests;
  state.hold = true;
  await tick(page);
  await expect.poll(() => state.feedRequests).toBe(previous + 1);
  await tick(page);
  expect(state.feedRequests).toBe(previous + 1);
  state.holdMark = true;
  await page.getByRole("button", { name: "Mark all as read", exact: true })
    .click();
  state.hold = false;
  release();
  releaseMark();
  await expect(page.locator("#notifications-title")).toHaveText(
    "Notifications",
  );
  await expect(page.locator("button[data-notification-mark-unread]"))
    .toHaveCount(0);
});

test("a delayed unread count cannot undo a confirmed read", async ({ context, page }) => {
  const { state } = await fixture(context);
  await signInHostedFixture(page, "en");
  let release = () => {};
  const delayedCount = new Promise<void>(resolve => { release = resolve; });
  let freshCounts = 0;
  await page.route("**/api/notifications/unread-count", async route => {
    if (state.unread === 0) {
      freshCounts++;
      return route.fulfill({ json: { count: 0 } });
    }
    await delayedCount;
    return route.fulfill({ json: { count: 1 }, headers: { "x-fixture-count": "stale" } });
  });
  await page.route("**/api/notifications/1/read", route => {
    state.unread = 0;
    state.items = state.items.map(item => ({ ...item, readAt: "2026-11-14T00:01:00Z" }));
    return route.fulfill({ status: 204 });
  });

  const staleResponse = page.waitForResponse(response => response.headers()["x-fixture-count"] === "stale");
  const mark = page.locator("button[data-notification-mark-unread]");
  try {
    await page.goto("/en/notifications");
    await mark.click();
    await expect(mark).toHaveCount(0);
  } finally {
    release();
  }
  await (await staleResponse).finished();
  await expect.poll(() => freshCounts).toBeGreaterThan(0);
  await expect(page.locator("#notifications-title")).toHaveText("Notifications");
  await expect(mark).toHaveCount(0);
});

test("the navigation badge keeps the latest unread count", async ({ context, page }) => {
  const { state, release } = await fixture(context);
  await openNotifications(page, "en");
  const badge = page.locator("header").getByRole("button", { name: /^Account\b/ }).locator("[aria-label]");
  await expect(badge).toHaveText("1");
  const refreshBadge = () => page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("rewind:unread-counts-changed", { detail: "notifications" }));
  });
  const requests = state.countRequests;
  state.unread = 3;
  state.hold = true;
  const staleResponse = page.waitForResponse(async response =>
    response.url().endsWith("/notifications/unread-count") && (await response.json()).count === 3);
  try {
    await refreshBadge();
    await expect.poll(() => state.countRequests).toBe(requests + 1);
    state.unread = 2;
    state.hold = false;
    await refreshBadge();
    await expect(badge).toHaveText("2");
  } finally {
    release();
  }
  await staleResponse;
  await page.evaluate(() => new Promise<void>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  await expect(badge).toHaveText("2");
});

test("a notification arriving during mark-all remains in the unread count", async ({ context, page }) => {
  const { state } = await fixture(context);
  await openNotifications(page, "en");
  await page.route("**/api/notifications/read-all", route => {
    state.items = [
      notification(2, "Bob"),
      ...state.items.map(item => ({ ...item, readAt: "2026-11-14T00:01:00Z" })),
    ];
    state.unread = 1;
    return route.fulfill({ status: 204 });
  });
  await page.getByRole("button", { name: "Mark all as read", exact: true }).click();
  await expect(page.locator('button[data-notification-mark-unread="1"]')).toHaveCount(0);
  await expect(page.locator("#notifications-title")).toHaveText("Notifications (1)");
  await tick(page);
  await expect(page.getByRole("link", { name: "Bob", exact: true })).toBeVisible();
  await expect(page.locator('button[data-notification-mark-unread="2"]')).toBeVisible();
});

test("an old account's notification poll cannot populate the next account", async ({ context, page }) => {
  const { state, release } = await fixture(context);
  await openNotifications(page, "en");
  const requests = state.feedRequests;
  state.hold = true;
  await tick(page);
  await expect.poll(() => state.feedRequests).toBe(requests + 1);
  await page.locator("header").getByRole("button", {
    name: /^Account\b/,
  }).click();
  await page.locator("header").getByRole("button", {
    name: "Log out",
    exact: true,
  }).click();
  await expect(page).toHaveURL(/\/en\/login\/?$/);
  await page.getByLabel("Email", { exact: true }).fill("next@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill(
    "fixture-next-password",
  );
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/notifications\/?$/);
  state.hold = false;
  release();
  await expect(page.getByRole("link", { name: "Alice", exact: true }))
    .toHaveCount(0);
  await expect(page.locator("#notifications-title")).toHaveText(
    "Notifications",
  );
});

test("notification settings discard a previous account's failed change on session switch", async ({ context, page }) => {
  await fixture(context);
  let newAccountReads = 0;
  const writes: unknown[] = [];
  await page.route("**/api/notifications/preferences", route => {
    const request = route.request();
    if (request.method() !== "GET") {
      writes.push(request.postDataJSON());
      return route.fulfill({ status: 503, json: {} });
    }
    if (request.headers().authorization?.endsWith("-6")) {
      newAccountReads += 1;
      if (newAccountReads === 1) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { followsEnabled: false, reviewLikesEnabled: false } });
    }
    return route.fulfill({ json: { followsEnabled: true, reviewLikesEnabled: true } });
  });
  await openNotifications(page, "en");
  const settings = page.getByRole("region", { name: "Notification settings", exact: true });
  const follows = settings.getByRole("checkbox", { name: "New followers", exact: true });
  await expect(follows).toBeChecked();
  await follows.click();
  const oldReceipt = settings.locator("[data-notification-preferences-save-retry]");
  await expect(oldReceipt.getByRole("button", { name: "Retry", exact: true })).toBeVisible();

  const accountTab = await context.newPage();
  await accountTab.goto("/en/email-action/#rewind_action=signup&type=email&token_hash=fixture-next-account");
  await accountTab.getByRole("button", { name: "Confirm email", exact: true }).click();
  await expect(accountTab).toHaveURL(/\/en\/films\/?$/);
  await expect(settings.getByText("Could not load notification settings.", { exact: true })).toBeVisible();
  await expect(oldReceipt).toHaveCount(0);
  await settings.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(follows).toBeVisible();
  await expect(follows).not.toBeChecked();
  await expect(settings.getByRole("checkbox", { name: "Likes on my reviews", exact: true })).not.toBeChecked();
  expect(newAccountReads).toBe(2);
  expect(writes).toEqual([{ followsEnabled: false, reviewLikesEnabled: true }]);
});

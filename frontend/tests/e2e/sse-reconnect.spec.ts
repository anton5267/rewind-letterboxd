import { expect, test } from "@playwright/test";

type TestEventSource = EventTarget & { closed: boolean; url: string };
type EventSourceWindow = Window & { rewindEventSources: TestEventSource[] };

test("Spring notifications refresh missed items when the SSE stream reopens", async ({ page }) => {
  test.skip(process.env.VITE_SUPABASE_AUTH_ENABLED === "true", "Requires the local Spring notification transport.");
  await page.addInitScript(() => {
    const sources: TestEventSource[] = [];
    class MockEventSource extends EventTarget {
      closed = false;
      onerror: ((event: Event) => void) | null = null;
      constructor(public url: string) {
        super();
        sources.push(this);
      }
      close() { this.closed = true; }
      dispatchEvent(event: Event) {
        const result = super.dispatchEvent(event);
        if (event.type === "error") this.onerror?.(event);
        return result;
      }
    }
    (window as EventSourceWindow).rewindEventSources = sources;
    Object.defineProperty(window, "EventSource", { value: MockEventSource, configurable: true });
  });

  let actor = "Alice";
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 7, username: "reader", role: "USER" } });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: actor === "Alice" ? 1 : 2 } });
    if (pathname === "/api/notifications/preferences") return route.fulfill({ json: { followsEnabled: true, reviewLikesEnabled: true } });
    if (pathname === "/api/notifications") return route.fulfill({ json: {
      content: [{ id: 1, type: "FOLLOW", createdAt: "2026-11-14T00:00:00Z", readAt: null,
        actor: { id: 8, username: actor.toLowerCase(), displayName: actor, avatarUrl: null }, relatedUserId: 8, reviewId: null }],
      totalPages: 1, totalElements: 1, number: 0,
    } });
    return route.fulfill({ json: {} });
  });

  await page.goto("/uk/notifications");
  await expect(page.getByRole("link", { name: "Alice", exact: true })).toBeVisible();
  await page.waitForFunction(() => (window as EventSourceWindow).rewindEventSources.length === 1);
  await page.evaluate(() => {
    const initial = (window as EventSourceWindow).rewindEventSources[0];
    initial.dispatchEvent(new Event("open"));
    initial.dispatchEvent(new Event("error"));
  });

  actor = "Bob";
  await page.waitForFunction(() => (window as EventSourceWindow).rewindEventSources.length === 2, null, { timeout: 5000 });
  const connection = await page.evaluate(() => {
    const [closed, replacement] = (window as EventSourceWindow).rewindEventSources;
    replacement.dispatchEvent(new Event("open"));
    return { previousClosed: closed.closed, path: replacement.url };
  });
  expect(connection).toEqual({ previousClosed: true, path: "/api/notifications/stream" });
  await expect(page.getByRole("link", { name: "Bob", exact: true })).toBeVisible();
  await expect(page.locator("#notifications-title")).toHaveText("Сповіщення (2)");
});

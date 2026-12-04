import { expect, test } from "@playwright/test";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

for (const [language, width] of [["uk", 393], ["en", 1440]] as const) {
  test(`reloading a deployed ${language} inbox keeps the open conversation at ${width}px`, async ({ context, page }) => {
    const message = {
      id: 1, conversationId: 11, senderId: 8, body: "A private fixture message",
      createdAt: "2026-11-14T00:00:00Z", readAt: "2026-11-14T00:00:01Z",
    };
    const conversation = {
      id: 11, otherUser: { id: 8, username: "alice", displayName: "Alice", avatarUrl: null },
      updatedAt: message.createdAt, lastMessage: message,
    };
    const paged = (content: unknown[]) => ({ content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0 });

    await installHostedAuthFixture(context);
    await seedHostedAuthSession(context);
    await context.route(url => Boolean(appApiPath(url.pathname)), route => {
      const request = route.request();
      const path = appApiPath(new URL(request.url()).pathname);
      if (path === "/api/conversations/11/read" && request.method() === "POST") return route.fulfill({ status: 204 });
      expect(request.method()).toBe("GET");
      if (path === "/api/users/me") return route.fulfill({ json: { id: 7, username: "reader", role: "USER" } });
      if (path.endsWith("unread-count")) return route.fulfill({ json: { count: 0 } });
      if (path === "/api/conversations") return route.fulfill({ json: paged([conversation]) });
      if (path === "/api/conversations/11/messages") return route.fulfill({ json: paged([message]) });
      if (path === "/api/genres") return route.fulfill({ json: [] });
      return route.fulfill({ json: paged([]) });
    });
    // Match the static directory redirect on both Pages hosts.
    await page.route(url => /\/(?:uk|en)\/messages$/.test(url.pathname), route => {
      const url = new URL(route.request().url());
      url.pathname += "/";
      return route.fulfill({ status: 308, headers: { location: url.href } });
    });

    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${language}/help/`);
    const header = page.getByRole("banner");
    await header.locator("button[aria-expanded]:visible").click();
    await header.getByRole("link", { name: language === "uk" ? "Повідомлення" : "Messages", exact: true }).click();
    const alice = page.getByRole("button", { name: /Alice/ });
    await alice.click();
    await expect(page.getByRole("log")).toContainText(message.body);

    await page.reload();
    await expect(alice).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("log")).toContainText(message.body);
  });
}

test("the canonical inbox address survives a guest detour through password recovery", async ({ context, page, baseURL }) => {
  const inbox = "/en/messages/?user=8#inbox";
  await installHostedAuthFixture(context);
  await context.route(url => Boolean(appApiPath(url.pathname)), route => {
    expect(route.request().method()).toBe("GET");
    const path = appApiPath(new URL(route.request().url()).pathname);
    if (path === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: [] });
  });

  await page.goto(inbox.slice(1));
  await expect(page).toHaveURL(new URL("en/login/", baseURL).href);
  await page.getByRole("link", { name: "Forgot password?", exact: true }).click();
  await page.reload();
  await expect(page.locator("#forgot-password-title")).toBeVisible();
  await page.getByRole("button", { name: "Return", exact: true }).click();
  await expect(page).toHaveURL(new URL("en/login/", baseURL).href);
  expect(await page.evaluate(() => window.history.state?.usr?.returnTo)).toBe(inbox);
});

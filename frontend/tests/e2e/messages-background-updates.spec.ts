import { type BrowserContext, expect, type Page, test } from "@playwright/test";

const empty = { content: [], totalElements: 0, totalPages: 0, number: 0 };
type Message = {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  createdAt: string;
  readAt: string | null;
};
type PollingWindow = Window & {
  tickMessagePolling(): void;
  setMessageVisibility(value: DocumentVisibilityState): void;
};

async function fixture(context: BrowserContext) {
  const state = {
    messages: new Map<number, Message[]>([[11, [{
      id: 1,
      conversationId: 11,
      senderId: 8,
      body: "First message",
      createdAt: "2026-11-14T00:00:00Z",
      readAt: "2026-11-14T00:00:01Z",
    }]], [12, []]]),
    reads: [] as number[],
    messageRequests: [] as number[],
    conversationRequests: 0,
    startRequests: 0,
    aliceMoved: false,
    fail: false,
    denied: false,
    hold: false,
    failRead: false,
    actor: 7,
  };
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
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
    let next = 900000;
    window.setInterval =
      ((callback: TimerHandler, delay?: number, ...args: unknown[]) => {
        if (delay !== 15000 || typeof callback !== "function") {
          return nativeInterval(callback, delay, ...args);
        }
        const id = next++;
        timers.set(id, callback as () => void);
        return id;
      }) as typeof window.setInterval;
    window.clearInterval = (id) => {
      timers.delete(id ?? 0);
      nativeClear(id);
    };
    Object.assign(window, {
      tickMessagePolling: () => timers.forEach((callback) => callback()),
      setMessageVisibility: (value: DocumentVisibilityState) => {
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
  await context.route("**/auth/v1/token**", (route) => {
    state.actor = route.request().postDataJSON().email?.startsWith("next")
      ? 6
      : 7;
    return route.fulfill({
      json: {
        access_token: `fixture-access-${state.actor}`,
        refresh_token: `fixture-refresh-${state.actor}`,
        token_type: "bearer",
        expires_in: 3600,
        user: {
          id: `b1f5872a-148b-4878-8581-06b809b2992${state.actor}`,
          email: "fixture@example.invalid",
          aud: "authenticated",
          role: "authenticated",
          app_metadata: {},
          user_metadata: {},
          created_at: "2026-11-14T00:00:00Z",
        },
      },
    });
  });
  await context.route(
    (url) => url.pathname.startsWith("/api/") || url.pathname.includes("/functions/v1/rewind-api/api/"),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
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
      if (apiPath.endsWith("unread-count")) {
        return route.fulfill({
          json: { count: 0 },
        });
      }
      if (apiPath === "/api/conversations") {
        if (request.method() === "POST") {
          state.startRequests++;
          return route.fulfill({ status: 405 });
        }
        state.conversationRequests++;
        const number = Number(url.searchParams.get("page") ?? 0);
        const ids = state.actor === 7 ? state.aliceMoved ? number === 0 ? [12] : [11] : [11, 12] : [12];
        return route.fulfill({
          json: {
            ...empty,
            number,
            totalPages: state.aliceMoved ? 2 : 1,
            totalElements: state.actor === 7 ? 2 : 1,
            content: ids.map((id) => ({
              id,
              otherUser: {
                id: id === 11 ? 8 : 9,
                username: id === 11 ? "alice" : "bob",
                displayName: id === 11 ? "Alice" : "Bob",
                avatarUrl: null,
              },
              updatedAt: "2026-11-14T00:00:00Z",
              lastMessage: state.messages.get(id)?.[0] ?? null,
            })),
          },
        });
      }
      if (apiPath === "/api/users/8/profile") return route.fulfill({ json: {
        id: 8, username: "alice", displayName: "Alice", avatarUrl: null, hq: false,
        socialLinks: [], lists: [], recentReviews: [], ratingDistribution: [],
        stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
      } });
      const match = apiPath.match(
        /^\/api\/conversations\/(\d+)\/(messages|read)$/,
      );
      if (match) {
        const id = Number(match[1]);
        if (match[2] === "read") {
          state.reads.push(id);
          if (state.failRead) return route.fulfill({ status: 503, json: {} });
          for (const message of state.messages.get(id) ?? []) {
            message.readAt = "2026-11-14T00:00:02Z";
          }
          return route.fulfill({ status: 204, body: "" });
        }
        state.messageRequests.push(id);
        const snapshot = structuredClone(state.messages.get(id) ?? []);
        if (state.hold) await gate;
        if (state.denied) return route.fulfill({ status: 403, json: {} });
        if (state.fail) return route.fulfill({ status: 503, json: {} });
        const page = Number(url.searchParams.get("page") ?? 0);
        return route.fulfill({
          json: {
            content: page === 0
              ? snapshot.slice(0, 50)
              : snapshot.slice(50, 100),
            totalPages: Math.ceil(snapshot.length / 50),
            totalElements: snapshot.length,
            number: page,
          },
        });
      }
      return route.fulfill({ json: empty });
    },
  );
  return { state, release };
}

async function openMessages(page: Page, lang: "uk" | "en") {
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
  await page.goto(`/${lang}/messages`);
  await page.getByRole("button", { name: /Alice/ }).click();
  await expect(page.getByRole("log")).toBeVisible();
}
const tick = (page: Page) =>
  page.evaluate(() => (window as PollingWindow).tickMessagePolling());

test("message reconnect refreshes the open thread after an in-flight poll", async ({ context, page }) => {
  const { state, release } = await fixture(context);
  await openMessages(page, "en");
  const thread = page.getByRole("log");
  await expect(thread.getByText("First message")).toBeVisible();
  await expect.poll(() => state.reads).toEqual([11]);
  const requests = state.messageRequests.length;
  state.hold = true;
  try {
    await tick(page);
    await expect.poll(() => state.messageRequests.length).toBe(requests + 1);
    state.messages.get(11)!.unshift({
      id: 2, conversationId: 11, senderId: 8, body: "Received while reconnecting",
      createdAt: "2026-11-14T00:01:00Z", readAt: null,
    });
    await page.evaluate(() => {
      window.dispatchEvent(new Event("online"));
      window.dispatchEvent(new Event("online"));
    });
    expect(state.messageRequests).toHaveLength(requests + 1);
  } finally {
    state.hold = false;
    release();
  }
  await expect(thread.getByText("Received while reconnecting")).toBeVisible();
  expect(state.messageRequests).toHaveLength(requests + 2);
  await expect.poll(() => state.reads).toEqual([11, 11]);
});

test("message retries keep focus on their own action when several requests fail", async ({ context, page }) => {
  const { state } = await fixture(context);
  state.failRead = true;
  let sends = 0;
  await page.route("**/api/conversations/11/messages", route => {
    if (route.request().method() !== "POST") return route.fallback();
    sends += 1;
    if (sends === 1) return route.fulfill({ status: 503, json: {} });
    const message = { id: 2, conversationId: 11, senderId: 7, body: "Draft for this conversation", createdAt: "2026-11-14T01:00:00Z", readAt: null };
    state.messages.get(11)?.unshift(message);
    return route.fulfill({ status: 201, json: message });
  });
  await page.setViewportSize({ width: 393, height: 852 });
  await openMessages(page, "en");

  const retryFor = (text: string) => page.getByRole("alert").filter({ hasText: text }).getByRole("button", { name: "Retry", exact: true });
  const readRetry = retryFor("Could not mark this conversation as read.");
  await expect(readRetry).toBeVisible();
  state.fail = true;
  await tick(page);
  await expect(retryFor("Could not refresh messages.")).toBeVisible();

  await readRetry.press("Enter");
  await expect.poll(() => state.reads.length).toBe(2);
  await expect(readRetry).toBeFocused();

  const composer = page.getByRole("textbox", { name: "Message text" });
  await composer.fill("Draft for this conversation");
  await page.getByRole("button", { name: "Message", exact: true }).click();
  const sendRetry = retryFor("Could not send the message.");
  await expect(sendRetry).toBeFocused();
  await expect(composer).toHaveValue("Draft for this conversation");

  state.fail = false;
  state.failRead = false;
  await sendRetry.press("Enter");
  await expect(page.getByRole("log")).toContainText("Draft for this conversation");
  await expect(composer).toBeFocused();
  await expect(composer).toHaveValue("");
  expect(sends).toBe(2);
});

test("returning from a participant's profile restores the existing conversation without creating one", async ({ context, page }) => {
  const { state } = await fixture(context);
  await page.setViewportSize({ width: 393, height: 852 });
  await openMessages(page, "en");
  const composer = page.getByRole("textbox", { name: "Message text" });
  await composer.fill("Draft before opening the profile");
  await page.getByRole("link", { name: "Alice", exact: true }).click();
  await expect(page).toHaveURL("/en/users/8");
  await expect(page.getByRole("heading", { level: 1, name: "Alice", exact: true })).toBeVisible();
  state.aliceMoved = true;
  await page.goBack();
  await expect(page.getByRole("log")).toContainText("First message");
  await expect(page.getByRole("button", { name: /Alice/ })).toHaveAttribute("aria-pressed", "true");
  await expect(composer).toHaveValue("Draft before opening the profile");
  await page.reload();
  await expect(page.getByRole("log")).toContainText("First message");
  await expect(composer).toHaveValue("");
  expect(state.startRequests).toBe(0);
});

test("switching conversations keeps each unsent draft with its recipient", async ({ context, page }) => {
  await fixture(context);
  await openMessages(page, "en");
  const composer = page.getByRole("textbox", { name: "Message text" });
  await composer.fill("Draft for Alice");

  await page.getByRole("button", { name: /Bob/ }).click();
  await expect(page.getByRole("heading", { name: "Bob", exact: true })).toBeVisible();
  await expect(composer).toHaveValue("");
  await composer.fill("Draft for Bob");

  await page.getByRole("button", { name: /Alice/ }).click();
  await expect(composer).toHaveValue("Draft for Alice");
  await page.getByRole("button", { name: /Bob/ }).click();
  await expect(composer).toHaveValue("Draft for Bob");
});

for (const outcome of ["is sent only once", "requires a retry"] as const) {
  test(`a pending message ${outcome} after returning from a participant's profile`, async ({ context, page }) => {
    const { state } = await fixture(context);
    const posts: string[] = [];
    let release = () => {};
    const inFlight = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/conversations/11/messages", async route => {
      if (route.request().method() !== "POST") return route.fallback();
      const body = route.request().postDataJSON().body as string;
      posts.push(body);
      await inFlight;
      if (outcome === "requires a retry" && posts.length === 1) return route.fulfill({ status: 503, json: {} });
      const message = { id: 2, conversationId: 11, senderId: 7, body, createdAt: "2026-11-14T00:01:00Z", readAt: null };
      state.messages.get(11)?.unshift(message);
      return route.fulfill({ status: 201, json: message });
    });
    await openMessages(page, "en");
    const composer = page.getByRole("textbox", { name: "Message text" });
    const submit = page.locator("form button[type=submit]");
    try {
      await composer.fill("Only send this once");
      await submit.click();
      await expect.poll(() => posts).toEqual(["Only send this once"]);
      await page.getByRole("link", { name: "Alice", exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Alice", exact: true })).toBeVisible();
      await page.goBack();
      await expect(composer).toHaveValue("Only send this once");
      await expect(composer).toHaveJSProperty("readOnly", true);
      await expect(submit).toBeDisabled();
      await composer.press("Enter");
      expect(posts).toHaveLength(1);
    } finally {
      release();
    }
    if (outcome === "requires a retry") {
      const retry = page.getByRole("button", { name: "Retry", exact: true });
      await expect(retry).toBeVisible();
      await expect(composer).toHaveValue("Only send this once");
      await retry.click();
    }
    await expect(page.getByRole("log")).toContainText("Only send this once");
    await expect(composer).toHaveValue("");
    expect(posts).toEqual(outcome === "requires a retry" ? ["Only send this once", "Only send this once"] : ["Only send this once"]);
  });
}

for (const status of [503, 403]) {
  test(`confirmed messages handle a ${status} refresh without a duplicate send`, async ({ context, page }) => {
    const { state } = await fixture(context);
    const posts: string[] = [];
    await page.route("**/api/conversations/11/messages", route => {
      if (route.request().method() !== "POST") return route.fallback();
      const { body } = route.request().postDataJSON() as { body: string };
      posts.push(body);
      const message = {
        id: posts.length + 1, conversationId: 11, senderId: 7, body,
        createdAt: `2026-11-14T00:0${posts.length}:00Z`, readAt: null,
      };
      state.messages.get(11)?.unshift(message);
      state.fail = status === 503;
      state.denied = status === 403;
      return route.fulfill({ status: 201, json: message });
    });

    await page.setViewportSize({ width: status === 503 ? 393 : 1440, height: 900 });
    await openMessages(page, "en");
    const log = page.getByRole("log");
    const composer = page.getByRole("textbox", { name: "Message text" });
    const submit = page.locator("form button[type=submit]");
    await expect(log).toContainText("First message");
    await composer.fill("Confirmed outgoing message");
    await submit.click();
    const alert = page.getByRole("alert").filter({
      hasText: status === 403 ? "This conversation is unavailable." : "Could not load messages.",
    });
    await expect(alert).toBeVisible();
    await expect(composer).toHaveValue("");
    if (status === 503) {
      await expect(log).toContainText("First message");
      await expect(log).toContainText("Confirmed outgoing message");
      await composer.fill("Another confirmed message");
      await submit.click();
      await expect(log).toContainText("Another confirmed message");
      await expect(log.getByText("Confirmed outgoing message", { exact: true })).toHaveCount(1);
      await expect(alert).toBeVisible();
      await page.getByRole("link", { name: "Alice", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Alice", exact: true, level: 1 })).toBeVisible();
      await page.goBack();
      await expect(alert).toBeVisible();
      await expect(log).toContainText("Another confirmed message");
      await expect(log.getByText("Confirmed outgoing message", { exact: true })).toHaveCount(1);
    } else {
      await expect(log).toHaveCount(0);
    }

    state.fail = false;
    state.denied = false;
    await alert.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(alert).toHaveCount(0);
    await expect(log.getByText("Confirmed outgoing message", { exact: true })).toHaveCount(1);
    expect(posts).toEqual(status === 503 ? ["Confirmed outgoing message", "Another confirmed message"] : ["Confirmed outgoing message"]);
  });
}

for (const lang of ["uk", "en"] as const) {
  test(`open messages receive incoming content, keep the draft and pause background reads in ${lang}`, async ({ context, page }) => {
    const { state } = await fixture(context);
    await openMessages(page, lang);
    const composer = page.getByRole("textbox", {
      name: lang === "uk" ? "Текст повідомлення" : "Message text",
      exact: true,
    });
    await composer.fill("Unsent draft");
    state.messages.get(11)!.unshift({
      id: 2,
      conversationId: 11,
      senderId: 8,
      body: "Incoming while open",
      createdAt: "2026-11-14T00:01:00Z",
      readAt: null,
    });
    await tick(page);
    await expect(page.getByText("Incoming while open", { exact: true }).last())
      .toBeVisible();
    await expect(composer).toHaveValue("Unsent draft");
    await expect(composer).toBeFocused();
    await expect.poll(() => state.reads.length).toBe(2);
    await page.evaluate(() =>
      (window as PollingWindow).setMessageVisibility("hidden")
    );
    const reads = state.messageRequests.length;
    await tick(page);
    expect(state.messageRequests.length).toBe(reads);
    await page.evaluate(() =>
      (window as PollingWindow).setMessageVisibility("visible")
    );
    await expect.poll(() => state.messageRequests.length).toBeGreaterThan(
      reads,
    );
    state.fail = true;
    await tick(page);
    await expect(page.getByRole("alert")).toContainText(
      lang === "uk"
        ? "Не вдалося оновити повідомлення."
        : "Could not refresh messages.",
    );
    await expect(page.getByText("Incoming while open", { exact: true }).last())
      .toBeVisible();
    state.fail = false;
    await page.getByRole("alert").getByRole("button").click();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(composer).toHaveValue("Unsent draft");
    state.failRead = true;
    state.messages.get(11)!.unshift({
      id: 3,
      conversationId: 11,
      senderId: 8,
      body: "Unread after a failed receipt",
      createdAt: "2026-11-14T00:02:00Z",
      readAt: null,
    });
    await tick(page);
    await expect(page.getByRole("alert")).toBeVisible();
    state.failRead = false;
    await tick(page);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
}

test("message history remains stable until the reader opens new messages", async ({ context, page }) => {
  const { state } = await fixture(context);
  state.messages.set(
    11,
    Array.from(
      { length: 51 },
      (_, index) => ({
        id: 51 - index,
        conversationId: 11,
        senderId: 8,
        body: `History ${51 - index}`,
        createdAt: "2026-11-14T00:00:00Z",
        readAt: "2026-11-14T00:00:01Z",
      }),
    ),
  );
  await openMessages(page, "en");
  await page.getByRole("button", { name: "Older", exact: true }).click();
  await expect(page.getByRole("log")).toHaveText(/History 1/);
  const readCount = state.reads.length;
  state.messages.get(11)!.unshift({
    id: 52,
    conversationId: 11,
    senderId: 8,
    body: "Newest incoming",
    createdAt: "2026-11-14T00:01:00Z",
    readAt: null,
  });
  await tick(page);
  const latest = page.getByRole("button", {
    name: "Show new messages",
    exact: true,
  });
  await expect(latest).toBeVisible();
  await expect(page.getByRole("log")).toHaveText(/History 1/);
  expect(state.reads.length).toBe(readCount);
  await latest.click();
  await expect(
    page.getByRole("log").getByText("Newest incoming", { exact: true }),
  ).toBeVisible();
  await expect(latest).toHaveCount(0);
});

test("message polling serializes requests and ignores a delayed previous conversation", async ({ context, page }) => {
  const { state, release } = await fixture(context);
  await openMessages(page, "en");
  state.messages.get(11)!.unshift({
    id: 2,
    conversationId: 11,
    senderId: 8,
    body: "Delayed old conversation",
    createdAt: "2026-11-14T00:01:00Z",
    readAt: null,
  });
  state.hold = true;
  await tick(page);
  await expect.poll(() => state.messageRequests.length).toBe(2);
  await tick(page);
  expect(state.messageRequests.length).toBe(2);
  state.hold = false;
  await page.getByRole("button", { name: /Bob/ }).click();
  await expect(page.getByRole("heading", { name: "Bob", exact: true }))
    .toBeVisible();
  release();
  await expect.poll(() => state.messageRequests.length).toBe(3);
  await expect(page.getByRole("log")).toHaveCount(0);
  await expect(page.getByText("Delayed old conversation", { exact: true }))
    .toHaveCount(0);
  expect(state.reads.filter((id) => id === 11)).toHaveLength(1);
});

test("losing access during send retries only the conversation read and retains the draft", async ({ context, page }) => {
  const { state } = await fixture(context);
  const posts: string[] = [];
  await page.route("**/api/conversations/11/messages", route => {
    if (route.request().method() !== "POST") return route.fallback();
    posts.push(route.request().postDataJSON().body);
    state.denied = true;
    return route.fulfill({ status: 404, json: { message: "Conversation not found" } });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await openMessages(page, "en");
  const composer = page.getByRole("textbox", { name: "Message text" });
  await composer.fill("Draft for Alice");
  await composer.press("Enter");
  const retry = page.getByRole("alert").filter({ hasText: "This conversation is unavailable" }).getByRole("button", { name: "Retry" });
  await expect(retry).toBeFocused();
  const textBottom = await page.getByRole("alert").evaluate(alert => {
    const text = document.createRange();
    text.setStart(alert, 0);
    text.setEndBefore(alert.querySelector("button")!);
    return text.getBoundingClientRect().bottom;
  });
  expect((await retry.boundingBox())!.y).toBeGreaterThanOrEqual(textBottom + 4);
  await expect(page.getByRole("button", { name: /Alice/ })).not.toContainText("First message");
  await expect(page.getByRole("log")).toHaveCount(0);
  await expect(composer).not.toBeEditable();
  await expect(page.locator("form button[type=submit]")).toBeDisabled();
  await retry.press("Enter");
  await expect(retry).toBeFocused();
  await expect(composer).toHaveValue("Draft for Alice");
  state.denied = false;
  await retry.press("Enter");
  await expect(page.getByRole("log")).toContainText("First message");
  await expect(composer).toBeEditable();
  await expect(composer).toHaveValue("Draft for Alice");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(posts).toEqual(["Draft for Alice"]);
});

for (const issue of ["empty", "wrong thread", "wrong author", "wrong text"] as const) {
  test(`unconfirmed delivery keeps the draft with Alice (${issue})`, async ({ context, page }) => {
    await fixture(context);
    const posts: string[] = [];
    await page.route("**/api/conversations/11/messages", route => {
      if (route.request().method() !== "POST") return route.fallback();
      const { body } = route.request().postDataJSON();
      posts.push(body);
      return route.fulfill({ status: 200, json: issue === "empty" ? {} : {
        id: 20, conversationId: issue === "wrong thread" ? 12 : 11,
        senderId: issue === "wrong author" ? 8 : 7, body: issue === "wrong text" ? "Other text" : body,
        createdAt: "2026-11-14T01:00:00Z", readAt: null,
      } });
    });
    await openMessages(page, "en");
    const composer = page.getByRole("textbox", { name: "Message text" });
    await composer.fill("Draft for Alice");
    await composer.press("Enter");
    const warning = page.getByRole("alert").filter({ hasText: "Delivery not confirmed" });
    await expect(warning).toBeVisible();
    await expect(composer).toHaveValue("Draft for Alice");
    await expect(page.getByRole("log")).not.toContainText("Other text");
    await page.getByRole("button", { name: /Bob/ }).click();
    await expect(composer).toHaveValue("");
    await expect(warning).toHaveCount(0);
    await composer.fill("Only for Bob");
    await page.getByRole("button", { name: /Alice/ }).click();
    await expect(warning).toBeVisible();
    await expect(composer).toHaveValue("Draft for Alice");
    await composer.fill("Edited draft");
    await expect(warning).toHaveCount(0);
    expect(posts).toEqual(["Draft for Alice"]);
  });
}

test("a background access denial locks sending until Retry restores the thread and draft", async ({ context, page }) => {
  const { state } = await fixture(context);
  await page.setViewportSize({ width: 393, height: 852 });
  await openMessages(page, "en");
  const composer = page.getByRole("textbox", {
    name: "Message text",
    exact: true,
  });
  await composer.fill("Retained draft");
  state.denied = true;
  await tick(page);
  await expect(page.getByRole("log")).toHaveCount(0);
  const alert = page.getByRole("alert");
  await expect(alert).toBeVisible();
  const send = page.locator("form button[type=submit]");
  await expect(send).toBeDisabled();
  await expect(composer).not.toBeEditable();
  await expect(composer).toHaveValue("Retained draft");

  await alert.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(alert).toBeVisible();
  await expect(send).toBeDisabled();

  state.denied = false;
  await alert.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("log")).toContainText("First message");
  await expect(alert).toHaveCount(0);
  await expect(composer).toBeEditable();
  await expect(composer).toHaveValue("Retained draft");
  await expect(send).toBeEnabled();
});

test("an old account's delayed poll cannot populate the next account", async ({ context, page }) => {
  const { state, release } = await fixture(context);
  await openMessages(page, "en");
  await page.getByRole("textbox", { name: "Message text", exact: true }).fill(
    "Previous account draft",
  );
  state.hold = true;
  await tick(page);
  await expect.poll(() => state.messageRequests.length).toBe(2);
  await page.locator("header").getByRole("button", {
    name: "Account",
    exact: true,
  }).click();
  await page.locator("header").getByRole("button", {
    name: "Log out",
    exact: true,
  }).click();
  await expect(page).toHaveURL(/\/en\/login\/?$/);
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(
    "next@example.invalid",
  );
  await page.getByLabel("Password", { exact: true }).fill(
    "fixture-next-password",
  );
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/messages\/?$/);
  state.hold = false;
  release();
  await page.getByRole("button", { name: /Bob/ }).click();
  await expect(page.getByRole("textbox", { name: "Message text", exact: true }))
    .toHaveValue("");
  await expect(page.getByText("First message", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Alice/ })).toHaveCount(0);
});

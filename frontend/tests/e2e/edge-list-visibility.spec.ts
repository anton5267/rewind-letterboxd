import { expect, test, type Page } from "@playwright/test";
import { seedHostedAuthSession } from "./fixtures/hosted-auth";

test("isolated Edge respects list visibility across separate signed-in browsers", async ({ page, browser, baseURL }) => {
  test.skip(!process.env.E2E_EDGE_LIST_TAG, "Requires the disposable Edge harness");
  test.setTimeout(75_000);
  expect(baseURL).toBe("http://127.0.0.1:5176");
  expect(process.env.VITE_SUPABASE_URL).toBe(baseURL);
  expect(process.env.VITE_API_BASE_URL).toBe("/api");
  expect(process.env.VITE_API_PROXY_TARGET).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/functions\/v1\/rewind-api$/);
  const id = process.env.E2E_EDGE_PRIVATE_LIST_ID;
  expect(id).toMatch(/^[1-9]\d*$/);
  const title = "Private film picks";
  const reader = await browser.newContext({ baseURL, viewport: { width: 393, height: 852 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedHostedAuthSession(page.context(), "owner-token", {
      id: "11111111-1111-4111-8111-111111111111", email: "owner@example.invalid",
    });
    await seedHostedAuthSession(reader, "actor-token", {
      id: "22222222-2222-4222-8222-222222222222", email: "actor@example.invalid",
    });
    const mobile = await reader.newPage();
    const response = (tab: Page, path: string, method = "GET") =>
      tab.waitForResponse(r => r.url() === baseURL + path && r.request().method() === method);
    const owner = response(page, "/api/users/me");
    await page.goto("/en/lists?list=" + id + "&mode=edit");
    expect(await (await owner).json()).toMatchObject({ username: "review-owner" });
    const visibility = page.locator("#edit-list-visibility");
    await expect(visibility).toHaveValue("private");
    const rows = page.locator("[data-list-item-id]");
    const ownerOrder = () => rows.evaluateAll(items => items.map(item =>
      Number(item.querySelector("a")!.getAttribute("href")!.split("/").filter(Boolean).pop())));
    await expect(rows).toHaveCount(3);
    const before = await ownerOrder();
    expect([...before].sort()).toEqual([1, 2, 5]);
    const expected = [before[1], before[0], before[2]];
    const reordered = response(page, "/api/lists/" + id + "/items/reorder", "PUT");
    await rows.first().getByRole("button", { name: /^Reorder:/ }).press("ArrowDown");
    expect((await reordered).status()).toBe(200);
    await expect.poll(ownerOrder).toEqual(expected);
    await page.reload();
    await expect.poll(ownerOrder).toEqual(expected);
    await expect(rows.locator("[data-list-rank]")).toHaveText(["1", "2", "3"]);
    const changeVisibility = async (value: "public" | "private", replies?: "SELF" | "ANYONE") => {
      if (replies) {
        const preference = page.getByRole("combobox", { name: "Allow replies from", exact: true });
        if (!await preference.isVisible()) await page.locator("details > summary").filter({ hasText: "More profile settings" }).click();
        await preference.selectOption(replies);
      }
      await visibility.selectOption(value);
      const saved = response(page, "/api/lists/" + id, "PATCH");
      await page.locator("form").filter({ has: visibility }).locator('button[type="submit"]').click();
      expect(await (await saved).json()).toMatchObject({
        name: title, isPublic: value === "public", ...(replies ? { replyPreference: replies } : {}),
      });
      await expect(visibility).toBeEnabled();
    };
    const publicResponse = () => response(mobile, "/api/lists/public/" + id);
    const denied = async (navigate: () => Promise<unknown>) => {
      const result = publicResponse();
      await navigate();
      expect((await result).status()).toBe(404);
      expect(await (await result).text()).not.toContain(title);
      await expect(mobile.locator("main [role=alert]")).toContainText("Цей список недоступний.");
      await expect(mobile.getByText(title)).toHaveCount(0);
    };
    const actor = response(mobile, "/api/users/me");
    await denied(() => mobile.goto("/uk/lists/public/" + id));
    expect(await (await actor).json()).toMatchObject({ username: "review-actor" });
    await changeVisibility("public", "SELF");
    const published = publicResponse();
    await mobile.locator("main [data-retry-button]").click();
    expect((await published).status()).toBe(200);
    await expect(mobile.locator("#public-list-heading")).toHaveText(title);
    const ranks = mobile.locator("[data-list-rank]");
    await expect(ranks).toHaveText(["1", "2", "3"]);
    expect(await ranks.evaluateAll(nodes => nodes.map(node => node.id))).toEqual(
      expected.map(movieId => `list-${id}-rank-${movieId}`));

    const thread = mobile.getByRole("region", { name: "Коментарі", exact: true });
    await thread.getByRole("button", { name: "Показати коментарі" }).click();
    const draft = thread.getByLabel("Ваш коментар");
    const text = "Моя добірка на вихідні";
    await draft.fill(text);
    const send = async (button: string, status: number) => {
      const saved = response(mobile, "/api/lists/public/" + id + "/comments", "POST");
      await thread.getByRole("button", { name: button, exact: true }).click();
      const result = await saved;
      expect(result.status()).toBe(status);
      return result.json();
    };
    await send("Надіслати", 403);
    await expect(thread.getByRole("alert")).toContainText("Власник списку обмежив коментування");
    await expect(draft).toHaveValue(text);
    await changeVisibility("private");
    await send("Спробувати ще", 404);
    await expect(thread.getByRole("alert")).toContainText("Цей список недоступний.");
    await expect(draft).toHaveValue(text);
    await changeVisibility("public", "ANYONE");
    const comment = await send("Спробувати ще", 200);
    expect(comment).toMatchObject({ text, username: "review-actor", listId: Number(id), publicationPending: false });
    await expect(draft).toHaveValue("");
    await expect(thread.getByText(text, { exact: true })).toBeVisible();
    await thread.getByRole("button", { name: "Редагувати коментар" }).click();
    const revised = text + "!";
    await thread.getByRole("textbox", { name: "Редагувати коментар" }).fill(revised);
    const updated = response(mobile, "/api/comments/" + comment.id, "PATCH");
    await thread.getByRole("button", { name: "Зберегти", exact: true }).click();
    expect(await (await updated).json()).toMatchObject({ id: comment.id, text: revised });
    await expect(thread.getByText(revised, { exact: true })).toBeVisible();
    await expect(thread.getByRole("button", { name: "Поскаржитися на коментар" })).toHaveCount(0);

    const ownerView = await page.context().newPage();
    const ownerIdentity = response(ownerView, "/api/users/me");
    await ownerView.goto("/en/lists/public/" + id);
    expect(await (await ownerIdentity).json()).toMatchObject({ username: "review-owner" });
    const discussion = ownerView.getByRole("region", { name: "Comments", exact: true });
    const replies = ownerView.waitForResponse(r => new URL(r.url()).pathname === "/api/lists/public/" + id + "/comments");
    await discussion.getByRole("button", { name: "Show comments" }).click();
    expect(await (await replies).json()).toMatchObject({ content: [{ id: comment.id, text: revised }] });
    await expect(discussion.getByText(revised, { exact: true })).toBeVisible();
    await expect(discussion.getByRole("button", { name: /^(Edit|Delete) comment$/ })).toHaveCount(0);
    await discussion.getByRole("button", { name: "Report comment" }).click();
    await discussion.getByRole("combobox").selectOption("SPAM");
    const report = response(ownerView, "/api/comments/" + comment.id + "/report", "POST");
    await discussion.getByRole("button", { name: "Submit report" }).click();
    expect((await report).status()).toBe(200);
    await expect(discussion.getByText("Report submitted.")).toBeVisible();
    await ownerView.close();

    await thread.getByRole("button", { name: "Видалити коментар" }).click();
    const removed = response(mobile, "/api/comments/" + comment.id, "DELETE");
    await mobile.getByRole("alertdialog").getByRole("button", { name: "Видалити коментар" }).click();
    expect((await removed).status()).toBe(204);
    await expect(thread.getByText(revised, { exact: true })).toHaveCount(0);
    await changeVisibility("private");
    await denied(() => mobile.reload());
    await page.reload();
    await expect(visibility).toHaveValue("private");
  } finally {
    await reader.close();
  }
});

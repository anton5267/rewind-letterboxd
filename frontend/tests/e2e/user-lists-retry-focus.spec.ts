import { expect, test, type Page } from "@playwright/test";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

const list = { id: 98001, name: "Keyboard list", description: "", listType: "CUSTOM", isPublic: false, tags: [] as string[] };
const pageOfLists = { content: [list], totalPages: 1, totalElements: 1, number: 0, size: 12 };

async function prepare(page: Page) {
  await installHostedAuthFixture(page.context());
  await seedHostedAuthSession(page.context());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/api/users/me", route => route.fulfill({ json: { id: 980, username: "list-owner", role: "USER" } }));
  await page.route("**/api/lists/my/page**", route => route.fulfill({ json: pageOfLists }));
  await page.route("**/api/lists/my", route => route.fulfill({ json: [list] }));
}

test("a mobile owner can return to their lists from a directly opened Watchlist", async ({ page }) => {
  await prepare(page);
  const watchlist = { ...list, name: "Watchlist", listType: "WATCHLIST" };
  await page.setViewportSize({ width: 393, height: 852 });
  await page.route("**/api/lists/my", route => route.fulfill({ json: [watchlist] }));
  await page.route("**/api/lists/my/page**", route => route.fulfill({ json: { ...pageOfLists, content: [watchlist] } }));
  await page.route("**/api/lists/98001/items", route => route.fulfill({ json: [] }));

  await page.goto("/uk/lists?list=98001");
  await expect(page.getByRole("heading", { name: "Watchlist", level: 1 })).toBeVisible();
  const back = page.getByRole("link", { name: "До профілю", exact: true });
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(/\/uk\/profile\?view=lists(?:#profile-lists)?$/);
});

test("linked list load retry restores focus on failure and focuses the title after recovery", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/lists/98001/items", route => route.fulfill({ json: [] }));
  let attempts = 0;
  await page.route("**/api/lists/my", route => {
    attempts += 1;
    return attempts < 3 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: [list] });
  });
  await page.goto("/uk/lists?list=98001&mode=view");
  const retry = page.getByRole("button", { name: "Спробувати ще", exact: true });
  await expect(retry).toBeVisible();
  await retry.focus();
  const repeatedFailure = page.waitForResponse(response => response.url().endsWith("/api/lists/my") && response.status() === 503);
  await retry.press("Enter");
  await (await repeatedFailure).finished();
  const retryAfterFailure = page.getByRole("button", { name: "Спробувати ще", exact: true });
  await expect(retryAfterFailure).toBeFocused();
  await retryAfterFailure.press("Enter");
  await expect(page.getByRole("heading", { name: "Keyboard list", level: 2 })).toBeFocused();
  expect(attempts).toBe(3);
});

test("a recovered linked list leaves focus on the navigation control the user chose", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/lists/98001/items", route => route.fulfill({ json: [] }));
  let release!: () => void;
  const recovery = new Promise<void>(resolve => { release = resolve; });
  let attempts = 0;
  await page.route("**/api/lists/my", async route => {
    if (++attempts === 1) return route.fulfill({ status: 503, json: {} });
    await recovery;
    await route.fulfill({ json: [list] });
  });
  try {
    await page.goto("/uk/lists?list=98001&mode=view");
    const retry = page.getByRole("button", { name: "Спробувати ще", exact: true });
    await retry.press("Enter");
    await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "true");
    const navigation = page.getByRole("banner").getByRole("link", { name: "Глобальний пошук", exact: true });
    await navigation.focus();
    await expect(navigation).toBeFocused();
    release();
    await expect(page.getByRole("heading", { name: "Keyboard list", level: 2 })).toBeVisible();
    await expect(navigation).toBeFocused();
  } finally { release(); }
});

test("closing the mobile list picker stops a pending TMDB import from adding to the list", async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 393, height: 852 });
  let releaseImport!: () => void;
  const importGate = new Promise<void>(resolve => { releaseImport = resolve; });
  const film = { id: 700, title: "Arrival", releaseDate: "2016-09-01", photoUrl: null };
  const additions: number[] = [];
  let items: { id: number; position: number; movie: typeof film }[] = [];
  await page.route("**/api/lists/98001/items", route => route.fulfill({ json: items }));
  await page.route("**/api/lists/98001/movies", route => {
    additions.push(route.request().postDataJSON().movieId);
    items = [{ id: 701, position: 0, movie: film }];
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/movies/search?**", route => route.fulfill({ json: {
    content: [], totalElements: 0, totalPages: 0, number: 0, size: 8,
  } }));
  await page.route("**/api/tmdb/movies/search?**", route => route.fulfill({ json: {
    content: [{ tmdbId: 329865, title: film.title, releaseDate: film.releaseDate }],
    page: 1, totalPages: 1, totalResults: 1,
  } }));
  await page.route("**/api/tmdb/movies/import", async route => {
    await importGate;
    await route.fulfill({ json: { movieId: film.id, title: film.title } });
  });

  await page.goto("/en/lists?list=98001&mode=edit");
  const entries = page.getByRole("button", { name: /^Edit entries/ });
  const search = page.getByRole("searchbox", { name: "Add a film", exact: true });
  const add = page.getByRole("button", { name: /Add to REWIND · Arrival/ });
  await entries.click();
  await search.fill("Arrival");
  const importStarted = page.waitForRequest("**/api/tmdb/movies/import");
  try {
    await add.click();
    await importStarted;
    await page.getByRole("button", { name: "List Settings", exact: true }).click();
    await expect(entries).toBeFocused();
    await expect(search).toHaveCount(0);
    const importFinished = page.waitForResponse("**/api/tmdb/movies/import");
    const noListWrite = expect(page.waitForRequest("**/api/lists/98001/movies", { timeout: 1500 })).rejects.toThrow(/timeout/i);
    releaseImport();
    await (await importFinished).finished();
    await noListWrite;
    expect(additions).toEqual([]);

    await entries.click();
    await search.fill("Arrival");
    await add.click();
    await expect.poll(() => additions).toEqual([700]);
    await expect(page.locator('[data-list-item-id="701"]')).toBeVisible();
    await expect(search).toHaveValue("");
    await expect(search).toBeFocused();
  } finally { releaseImport(); }
});

for (const confirmed of [false, true]) test(`returning to another list while deletion is ${confirmed ? "in flight" : "unconfirmed"}`, async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 900, height: 900 });
  const second = { ...list, id: 98002, name: "Second list" };
  let releaseDeletion!: () => void;
  const deletionGate = new Promise<void>(resolve => { releaseDeletion = resolve; });
  let deleted = false;
  const deletions: string[] = [];
  const currentLists = () => deleted ? [second] : [list, second];
  await page.route("**/api/lists/my", route => route.fulfill({ json: currentLists() }));
  await page.route("**/api/lists/my/page**", route => route.fulfill({ json: { ...pageOfLists, content: currentLists(), totalElements: currentLists().length } }));
  await page.route("**/api/lists/*/items", route => route.fulfill({ json: [] }));
  await page.route("**/api/lists/98001", async route => {
    deletions.push(route.request().method());
    await deletionGate;
    deleted = true;
    return route.fulfill({ status: 204 });
  });

  const secondUrl = "/en/lists?list=98002&mode=edit";
  await page.goto(secondUrl);
  const name = page.locator("#edit-list-name");
  await expect(name).toHaveValue(second.name);
  const firstList = page.getByRole("button", { name: list.name, exact: true });
  await firstList.click();
  await expect(name).toHaveValue(list.name);
  await page.getByRole("button", { name: "Delete list", exact: true }).click();
  const confirmation = page.getByRole("alertdialog", { name: "Delete list" });
  await expect(confirmation).toBeVisible();
  try {
    if (confirmed) {
      const request = page.waitForRequest("**/api/lists/98001");
      await confirmation.getByRole("button", { name: "Delete list", exact: true }).click();
      await request;
    }

    await page.goBack();
    await expect(page).toHaveURL(secondUrl);
    await expect(confirmation).toBeHidden();
    await expect(name).toHaveValue(second.name);
    await expect(firstList).toBeVisible();
    if (!confirmed) {
      expect(deletions).toEqual([]);
      return;
    }

    const response = page.waitForResponse("**/api/lists/98001");
    releaseDeletion();
    await (await response).finished();
    await expect(firstList).toHaveCount(0);
    await expect(name).toHaveValue(second.name);
    await expect(page).toHaveURL(secondUrl);
    expect(deletions).toEqual(["DELETE"]);
  } finally { releaseDeletion(); }
});

for (const width of [1440, 393]) {
  test(`draft film search retry restores focus after failure and recovery at ${width}px`, async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width, height: 900 });
    let attempts = 0;
    let release = () => {};
    const slowRetry = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/movies/search?**", async route => {
      if (new URL(route.request().url()).searchParams.get("q") !== "retry movie") return route.fulfill({ json: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 8 } });
      attempts += 1;
      if (attempts === 2) await slowRetry;
      return attempts < 3
        ? route.fulfill({ status: 503, json: {} })
        : route.fulfill({ json: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 8 } });
    });
    await page.goto("/uk/lists");
    await page.getByRole("button", { name: "Додати фільм", exact: true }).click();
    const query = page.getByRole("searchbox", { name: "Пошук фільмів" });
    await query.fill("retry movie");
    const retry = page.getByRole("button", { name: "Спробувати ще", exact: true });
    await expect(retry).toBeVisible();
    await retry.focus();
    await retry.press("Enter");
    try {
      await expect.poll(() => attempts).toBe(2);
      await expect(retry).toHaveAttribute("aria-busy", "true");
      await expect(retry).toBeFocused();
      await page.keyboard.press("Enter");
    } finally { release(); }
    await expect(retry).toHaveAttribute("aria-busy", "false");
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await expect(query).toBeFocused();
    await expect(query).toHaveValue("retry movie");
    expect(attempts).toBe(3);
  });

  test(`draft film search retry respects focus moved during recovery at ${width}px`, async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width, height: 900 });
    let attempts = 0;
    let release = () => {};
    const response = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/movies/search?**", async route => {
      if (++attempts === 1) return route.fulfill({ json: { totalElements: 1 } });
      await response;
      return route.fulfill({ json: { content: [{ id: 98316, title: "Recovered film", releaseDate: "2025-01-01" }] } });
    });
    await page.goto("/uk/lists");
    await page.getByRole("button", { name: "Додати фільм", exact: true }).click();
    const query = page.getByRole("searchbox", { name: "Пошук фільмів" });
    await query.fill("Recovered");
    const next = page.locator(width === 393 ? "#draft-film-search-mobile header button" : "#new-list-name");
    try {
      await page.getByRole("button", { name: "Спробувати ще", exact: true }).press("Enter");
      await expect.poll(() => attempts).toBe(2);
      await next.focus();
    } finally { release(); }
    await expect(page.getByRole("button", { name: /Recovered film/ })).toBeVisible();
    await expect(next).toBeFocused();
    await expect(query).toHaveValue("Recovered");
    expect(attempts).toBe(2);
    if (width === 393) {
      await page.getByRole("button", { name: /Recovered film/ }).click();
      await page.getByRole("button", { name: "Готово", exact: true }).click();
      await expect(page.getByText("1 фільм", { exact: true })).toBeVisible();
      const title = page.locator('[data-list-item-id="98316"] strong');
      await expect(title).toBeVisible();
      for (const phoneWidth of [320, 360, 380, 393]) {
        await page.setViewportSize({ width: phoneWidth, height: 900 });
        const label = page.getByText("Ранжований", { exact: true });
        expect(await label.evaluate(text => {
          const right = text.closest("label")!.parentElement!.getBoundingClientRect().right;
          return right - text.getBoundingClientRect().right;
        })).toBeGreaterThanOrEqual(4);
        expect(await title.evaluate(text => text.nextElementSibling!.getBoundingClientRect().top
          - text.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(3);
        await expect(page.locator("html")).toHaveJSProperty("scrollWidth", phoneWidth);
      }
    }
  });
}

test("selected list items retry restores focus on repeated error and to the title after recovery", async ({ page }) => {
  await prepare(page);
  let attempts = 0;
  await page.route("**/api/lists/98001/items", route => {
    attempts += 1;
    return attempts < 3 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: [] });
  });
  await page.goto("/uk/lists?list=98001&mode=edit");
  const retry = page.getByRole("button", { name: "Спробувати ще", exact: true });
  await expect(retry).toBeVisible();
  await retry.focus();
  await retry.press("Enter");
  const retryAfterFailure = page.getByRole("button", { name: "Спробувати ще", exact: true });
  await expect(retryAfterFailure).toBeFocused();
  await retryAfterFailure.press("Enter");
  await expect(page.getByRole("heading", { name: "Keyboard list", level: 2 })).toBeFocused();
  expect(attempts).toBe(3);
});

test("my lists catalog retry restores focus on repeated error and to its heading after recovery", async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 900, height: 900 });
  let attempts = 0;
  await page.route("**/api/lists/my/page**", route => {
    attempts += 1;
    return attempts < 3
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0, size: 12 } });
  });
  await page.route("**/api/lists/98001/items", route => route.fulfill({ json: [] }));
  await page.goto("/uk/lists?list=98001&mode=edit");
  const retry = page.locator('[aria-labelledby="my-lists-heading"]').getByRole("button", { name: "Спробувати ще", exact: true });
  await expect(retry).toBeVisible();
  await retry.focus();
  await retry.press("Enter");
  const retryAfterFailure = page.locator('[aria-labelledby="my-lists-heading"]').getByRole("button", { name: "Спробувати ще", exact: true });
  await expect(retryAfterFailure).toBeFocused();
  await retryAfterFailure.press("Enter");
  await expect(page.locator('[aria-labelledby="my-lists-heading"] h2')).toBeFocused();
  expect(attempts).toBe(3);
});

test("my lists catalog retry does not steal focus after the user tabs during a delayed response", async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 900, height: 900 });
  let attempts = 0;
  let releaseResponse = () => {};
  const responseReady = new Promise<void>(resolve => { releaseResponse = resolve; });
  await page.route("**/api/lists/my/page**", async route => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: {} });
    await responseReady;
    return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0, size: 12 } });
  });
  await page.route("**/api/lists/98001/items", route => route.fulfill({ json: [] }));
  await page.goto("/uk/lists?list=98001&mode=edit");
  const retry = page.locator('[aria-labelledby="my-lists-heading"]').getByRole("button", { name: "Спробувати ще", exact: true });
  await expect(retry).toBeVisible();
  await retry.focus();
  await retry.press("Enter");
  await expect(page.locator('[aria-labelledby="my-lists-heading"] [role="status"]')).toBeVisible();
  await page.keyboard.press("Tab");
  const tabTarget = await page.evaluateHandle(() => document.activeElement);
  releaseResponse();
  await expect(page.locator('[aria-labelledby="my-lists-heading"] h2')).toBeVisible();
  expect(await page.locator(":focus").evaluate((active, expected) => active === expected, tabTarget)).toBe(true);
  expect(attempts).toBe(2);
});

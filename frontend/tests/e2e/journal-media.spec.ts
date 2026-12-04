import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { seedHostedAuthSession } from "./fixtures/hosted-auth";

const covers = [1, 2, 3].map(number => `https://images.example.invalid/journal-${number}.png`);
const posters = [1, 2, 3].map(number => `https://images.example.invalid/award-poster-${number}.png`);
const contentBlocks = [
  { type: "heading", text: "Illustrated story", level: 2 },
  { type: "image", url: covers[0], alt: "A film illustration", caption: "Image caption", layout: "aside" },
  { type: "paragraph", text: "<script>window.injected = true</script>\n" + "Readable editorial content. ".repeat(35) },
  { type: "list", items: ["First item", "Second item"] },
  { type: "image", url: "https://images.example.invalid/missing.png", alt: "Missing illustration", caption: null, layout: "full" },
];
const article = { id: 17, slug: "media-story", language: "en", category: "Community", title: "Media story", excerpt: "An illustrated article",
  content: "Searchable article text", coverUrl: covers[0], coverImages: covers, contentBlocks,
  contributors: [{ id: 24, username: "sulyma", displayName: "Bohdan Sulyma", avatarUrl: "https://images.example.invalid/sulyma.png" },
    { id: 25, username: "petrova", displayName: "Anna Petrova", avatarUrl: null }],
  audioUrl: null, authorName: "Fixture editor", publishedAt: "2026-11-14T00:00:00Z" };
const empty = { content: [], totalElements: 0, totalPages: 0, number: 0 };

async function images(context: BrowserContext) {
  await context.route("https://images.example.invalid/**", route => {
    if (route.request().url().endsWith("missing.png")) return route.fulfill({ status: 404, body: "Missing" });
    return route.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAZkAAAAASUVORK5CYII=", "base64") });
  });
}

for (const lang of ["uk", "en"] as const) {
  test(`illustrated Journal preserves collage geometry, safe content and legacy rendering in ${lang}`, async ({ context, page }) => {
    await images(context);
    await context.route(url => url.pathname.startsWith("/api/"), route => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/journal/articles/media-story") return route.fulfill({ json: article });
      if (path === "/api/journal/articles/legacy-story") return route.fulfill({ json: { ...article, slug: "legacy-story", coverImages: null, contentBlocks: null, content: "Legacy first paragraph.\n\nLegacy second paragraph." } });
      if (path.endsWith("/archive")) return route.fulfill({ json: [] });
      if (path === "/api/journal/articles") return route.fulfill({ json: { ...empty, content: [article], totalElements: 1, totalPages: 1 } });
      return route.fulfill({ json: empty });
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/${lang}/journal/media-story`);
    const hero = page.locator('[class*="coverHero"]');
    await expect(hero.locator('[data-journal-cover="3"]')).toBeVisible();
    await expect(hero.locator("img")).toHaveCount(3);
    const geometry = await hero.boundingBox();
    expect(geometry?.x).toBeCloseTo(120, 0);
    expect(geometry?.width).toBe(1126);
    expect(geometry?.height).toBe(642);
    for (const image of await hero.locator("img").all()) expect((await image.boundingBox())?.width).toBeCloseTo(1126 / 3, 0);
    await expect(page.getByRole("heading", { name: "Illustrated story", level: 2 })).toBeVisible();
    await expect(page.getByRole("list", { name: lang === "uk" ? "Автори" : "Contributors" }).getByText("Bohdan Sulyma")).toBeVisible();
    await expect(page.getByRole("list", { name: lang === "uk" ? "Автори" : "Contributors" }).getByText("Anna Petrova")).toBeVisible();
    await expect(page.getByText("<script>window.injected = true</script>", { exact: false })).toBeVisible();
    expect(await page.evaluate(() => (window as Window & { injected?: boolean }).injected)).toBeUndefined();
    const aside = page.getByRole("img", { name: "A film illustration", exact: true });
    await expect(aside).toBeVisible();
    expect((await aside.boundingBox())?.width).toBe(174);
    expect((await aside.boundingBox())?.height).toBe(140);
    await expect(page.getByRole("listitem").filter({ hasText: "Second item" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Missing illustration", exact: true })).toContainText(lang === "uk" ? "Зображення недоступне" : "Image unavailable");
    await page.setViewportSize({ width: 393, height: 852 });
    await expect(aside).toHaveCSS("width", "260px");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
    await page.goto(`/${lang}/journal/legacy-story`);
    await expect(page.locator('[data-journal-cover]')).toHaveCount(0);
    await expect(page.locator('[class*="body"]').filter({ hasText: "Legacy first paragraph." })).toHaveText("Legacy first paragraph.\n\nLegacy second paragraph.");
    await page.goto(`/${lang}/journal`);
    await expect(page.locator('article [data-journal-cover="3"]')).toBeVisible();
    const leadContributors = page.locator("article").first().getByRole("list", { name: lang === "uk" ? "Автори" : "Contributors" });
    await expect(leadContributors.getByText("Bohdan Sulyma")).toBeVisible();
    await expect(leadContributors.getByText("Anna Petrova")).toBeVisible();
  });
}

async function admin(context: BrowserContext, page: Page, lang: "uk" | "en", initialArticle: typeof article | null = null) {
  const writes: Record<string, unknown>[] = [];
  let stored = initialArticle;
  let fail = true;
  await context.route("**/auth/v1/**", route => route.fulfill({ status: 404, json: {} }));
  await context.route("**/auth/v1/token**", route => route.fulfill({ json: {
    access_token: "fixture-access", refresh_token: "fixture-refresh", token_type: "bearer", expires_in: 3600,
    user: { id: "b1f5872a-148b-4878-8581-06b809b29927", email: "fixture@example.invalid", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-11-14T00:00:00Z" },
  } }));
  await context.route(url => url.pathname.startsWith("/api/"), route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/users/me") return route.fulfill({ json: { id: 7, username: "editor", role: "ADMIN" } });
    if (path.includes("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (path === "/api/admin/users") return route.fulfill({ json: { content: [{ id: 24, username: "sulyma", displayName: "Bohdan Sulyma", avatarUrl: "https://images.example.invalid/sulyma.png", email: "private@example.invalid", role: "USER", isActive: true, isHq: false, createdAt: null }], totalElements: 1, totalPages: 1, number: 0 } });
    if (path.startsWith("/api/admin/journal/articles")) {
      if (request.method() === "GET") return route.fulfill({ json: { ...empty, content: stored ? [stored] : [], totalElements: stored ? 1 : 0, totalPages: stored ? 1 : 0 } });
      const body = request.postDataJSON();
      writes.push(body);
      if (fail) { fail = false; return route.fulfill({ status: 503, json: {} }); }
      stored = { ...body, contributors: body.contributorIds?.map((id: number) => ({ id, username: "sulyma", displayName: "Bohdan Sulyma", avatarUrl: null })) ?? [], id: 17, publishedAt: body.published ? "2026-11-14T00:00:00Z" : null };
      return route.fulfill({ json: stored });
    }
    return route.fulfill({ json: empty });
  });
  await seedHostedAuthSession(context, "fixture-access-admin");
  await page.goto(`/${lang}/admin?view=articles`);
  return writes;
}

test("Journal Admin confirms before replacing or closing an unsaved draft", async ({ context, page }) => {
  await page.setViewportSize({ width: 393, height: 900 });
  const writes = await admin(context, page, "en", article);
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  const edit = page.getByRole("button", { name: "Edit article: Media story", exact: true });
  await title.fill("Unsaved headline");
  await edit.click();
  const confirmation = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  const keepEditing = confirmation.getByRole("button", { name: "Keep editing", exact: true });
  await expect(keepEditing).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(title).toHaveValue("Unsaved headline");
  await expect(edit).toBeFocused();
  await edit.click();
  await confirmation.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(title).toHaveValue("Media story");

  await title.fill("Unsaved edit");
  await edit.click();
  await expect(title).toHaveValue("Unsaved edit");
  await expect(page.getByRole("textbox", { name: "Article slug", exact: true })).toBeFocused();
  const cancel = page.getByRole("button", { name: "Cancel", exact: true });
  await cancel.click();
  await keepEditing.click();
  await expect(title).toHaveValue("Unsaved edit");
  await expect(cancel).toBeFocused();
  await cancel.click();
  await confirmation.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(title).toHaveValue("");
  await expect(edit).toBeFocused();
  expect(writes).toEqual([]);
});

test("Journal Admin warns before leaving a dirty editor through navigation or reload", async ({ context, page }) => {
  const writes = await admin(context, page, "en", article);
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  const lists = page.locator('a[href$="/admin?view=lists"]');
  await title.fill("Keep this draft");
  await lists.press("Enter");
  const confirmation = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  await expect(confirmation).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(title).toHaveValue("Keep this draft");
  await expect(lists).toBeFocused();

  const unload = page.waitForEvent("dialog", { timeout: 5000 });
  await page.evaluate(() => { window.setTimeout(() => window.location.reload(), 0); });
  const warning = await unload;
  expect(warning.type()).toBe("beforeunload");
  await warning.dismiss();
  await expect(title).toHaveValue("Keep this draft");

  await page.getByRole("button", { name: "All admin sections", exact: true }).press("Enter");
  const sections = page.getByRole("dialog", { name: "All admin sections", exact: true });
  const menuLists = sections.getByRole("link", { name: "Lists", exact: true });
  await menuLists.press("Enter");
  await expect(confirmation).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menuLists).toBeFocused();
  await menuLists.press("Enter");
  await confirmation.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(page).toHaveURL(/view=lists$/);
  await expect(sections).toBeHidden();
  await page.locator('a[href$="/admin?view=articles"]').click();
  await expect(title).toHaveValue("");
  await lists.click();
  await expect(page).toHaveURL(/view=lists$/);
  expect(writes).toEqual([]);
});

test("Journal Admin locks the submitted fields until a save finishes", async ({ context, page }) => {
  const writes = await admin(context, page, "en", article);
  const edit = page.getByRole("button", { name: "Edit article: Media story", exact: true });
  let releaseSave!: () => void;
  const pendingSave = new Promise<void>(resolve => { releaseSave = resolve; });
  await page.route("**/api/admin/journal/articles/17", async route => {
    await pendingSave;
    await route.fallback();
  });
  await edit.click();
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  const publish = page.getByRole("checkbox", { name: "Publish", exact: false });
  await title.fill("Updated headline");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  try {
    await expect(title).toBeDisabled({ timeout: 3000 });
    await expect(publish).toBeDisabled();
  } finally {
    releaseSave();
  }
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(title).toBeEnabled();
  await expect(title).toHaveValue("Updated headline");
  await expect(publish).toBeEnabled();
  await page.getByRole("button", { name: "Save", exact: true }).press("Enter");
  const receipt = page.getByRole("status").filter({ hasText: "Article saved." });
  await expect(receipt).toBeVisible();
  await expect(receipt).toBeFocused();
  await expect(page.getByRole("button", { name: "Edit article: Updated headline", exact: true })).toBeVisible();
  expect(writes.map(write => write.title)).toEqual(["Updated headline", "Updated headline"]);
});

for (const lang of ["uk", "en"] as const) {
  test(`Journal Admin creates, retries, reorders and clears illustrated content in ${lang}`, async ({ context, page }) => {
    await page.setViewportSize({ width: lang === "uk" ? 393 : 1440, height: 1000 });
    const writes = await admin(context, page, lang);
    const form = page.locator("form").filter({ has: page.getByLabel(lang === "uk" ? "Slug статті" : "Article slug", { exact: true }) });
    await form.getByLabel(lang === "uk" ? "Slug статті" : "Article slug", { exact: true }).fill("media-story");
    await form.getByLabel(lang === "uk" ? "Заголовок" : "Title", { exact: true }).fill("Media story");
    await form.getByLabel(lang === "uk" ? "Категорія" : "Category", { exact: true }).selectOption({ index: 1 });
    await form.getByLabel(lang === "uk" ? "Текст статті" : "Article content", { exact: true }).fill("First paragraph");
    await form.getByLabel(lang === "uk" ? "Знайти профілі авторів" : "Find contributor profiles", { exact: true }).fill("sulyma");
    await form.getByRole("button", { name: /Bohdan Sulyma.*@sulyma/ }).click();
    await expect(form.getByRole("list").filter({ hasText: "Bohdan Sulyma" })).toBeVisible();
    await form.getByRole("button", { name: lang === "uk" ? "Додати форматування та зображення" : "Add formatting and images", exact: true }).click();
    const type = form.getByRole("combobox", { name: lang === "uk" ? "Тип блоку" : "Block type", exact: true });
    const add = form.getByRole("button", { name: lang === "uk" ? "Додати блок" : "Add block", exact: true });
    await type.selectOption("heading"); await add.click();
    await form.getByLabel(lang === "uk" ? "Підзаголовок" : "Heading", { exact: true }).fill("Heading");
    await type.selectOption("image"); await add.click();
    await form.getByLabel(lang === "uk" ? "URL зображення" : "Image URL", { exact: true }).fill(covers[0]);
    await form.getByLabel(lang === "uk" ? "Опис зображення для читача екрана" : "Image description for screen readers", { exact: true }).fill("Artwork");
    await form.getByRole("combobox", { name: lang === "uk" ? "Розташування зображення" : "Image layout", exact: true }).selectOption("aside");
    await type.selectOption("paragraph"); await add.click();
    const extraBlock = form.getByRole("group", { name: lang === "uk" ? "4. Абзац" : "4. Paragraph", exact: true });
    await extraBlock.getByRole("button", { name: lang === "uk" ? "Прибрати блок" : "Remove block", exact: true }).press("Enter");
    await expect(form.getByLabel(lang === "uk" ? "URL зображення" : "Image URL", { exact: true })).toBeFocused();
    const cover = form.getByRole("group", { name: lang === "uk" ? "Обкладинка статті" : "Article cover", exact: true });
    await cover.locator('input[type="url"]').first().fill(covers[0]);
    await cover.getByRole("button", { name: lang === "uk" ? "Додати зображення обкладинки" : "Add cover image", exact: true }).click();
    await cover.locator('input[type="url"]').nth(1).fill(covers[1]);
    const posterStack = form.getByRole("group", { name: lang === "uk" ? "Постери історії" : "Story posters", exact: true });
    await posterStack.getByRole("button", { name: lang === "uk" ? "Додати постер" : "Add poster", exact: true }).click();
    await posterStack.locator('input[type="url"]').first().fill(posters[0]);
    await posterStack.getByRole("button", { name: lang === "uk" ? "Додати постер" : "Add poster", exact: true }).click();
    await posterStack.locator('input[type="url"]').nth(1).fill(posters[1]);
    const addCover = cover.getByRole("button", { name: lang === "uk" ? "Додати зображення обкладинки" : "Add cover image", exact: true });
    const removeCover = cover.getByRole("button", { name: lang === "uk" ? "Прибрати зображення обкладинки" : "Remove cover image", exact: true });
    await addCover.click();
    await cover.locator('input[type="url"]').nth(2).fill(covers[2]);
    await removeCover.last().press("Enter");
    await expect(cover.locator('input[type="url"]').nth(1)).toBeFocused();
    await removeCover.last().press("Enter");
    await expect(cover.locator('input[type="url"]').first()).toBeFocused();
    await addCover.click();
    await cover.locator('input[type="url"]').nth(1).fill(covers[1]);
    const create = form.getByRole("button", { name: lang === "uk" ? "Створити" : "Create", exact: true });
    await create.click(); await expect(page.getByRole("alert")).toBeVisible();
    await expect(form.getByLabel(lang === "uk" ? "Абзац" : "Paragraph", { exact: true })).toHaveValue("First paragraph");
    await create.click(); await expect.poll(() => writes.length).toBe(2);
    await expect(form.getByRole("status").filter({ hasText: lang === "uk" ? "Статтю створено." : "Article created." })).toBeVisible();
    expect(writes[1].coverImages).toEqual(covers.slice(0, 2));
    expect(writes[1].contributorIds).toEqual([24]);
    expect(writes[1].posterImages).toEqual(posters.slice(0, 2));
    expect(writes[1].content).toBe("First paragraph\n\nHeading");
    expect(writes[1].contentBlocks).toEqual([
      { type: "paragraph", text: "First paragraph" }, { type: "heading", text: "Heading", level: 2 },
      { type: "image", url: covers[0], alt: "Artwork", caption: null, layout: "aside" },
    ]);
    await page.getByRole("button", { name: new RegExp(`${lang === "uk" ? "Редагувати статтю" : "Edit article"}.*Media story`) }).click();
    await expect(form.getByRole("list", { name: lang === "uk" ? "Автори" : "Contributors" }).getByText("Bohdan Sulyma")).toBeVisible();
    await expect(posterStack.locator('input[type="url"]')).toHaveCount(2);
    await expect(posterStack.locator('input[type="url"]').nth(0)).toHaveValue(posters[0]);
    await expect(posterStack.locator('input[type="url"]').nth(1)).toHaveValue(posters[1]);
    const heading = form.getByLabel(lang === "uk" ? "Підзаголовок" : "Heading", { exact: true });
    const headingBlock = heading.locator("..").locator("..");
    const moveUp = headingBlock.getByRole("button", { name: lang === "uk" ? "Перемістити вище" : "Move up", exact: true });
    const moveDown = headingBlock.getByRole("button", { name: lang === "uk" ? "Перемістити нижче" : "Move down", exact: true });
    await moveUp.press("Enter");
    await expect(moveDown).toBeFocused();
    await moveDown.press("Enter");
    await expect(moveDown).toBeFocused();
    await moveDown.press("Enter");
    await expect(moveUp).toBeFocused();
    await moveUp.press("Enter");
    await moveUp.press("Enter");
    await expect(moveDown).toBeFocused();
    await heading.fill("Reordered heading"); await expect(heading).toBeFocused();
    const convert = form.getByRole("button", { name: lang === "uk" ? "Перетворити на звичайний текст" : "Convert to plain text", exact: true });
    await convert.click(); await page.getByRole("alertdialog").getByRole("button", { name: lang === "uk" ? "Скасувати" : "Cancel", exact: true }).click();
    await expect(heading).toHaveValue("Reordered heading");
    await convert.click(); await page.getByRole("alertdialog").getByRole("button", { name: lang === "uk" ? "Перетворити на звичайний текст" : "Convert to plain text", exact: true }).click();
    await expect(form.getByLabel(lang === "uk" ? "Текст статті" : "Article content", { exact: true })).toHaveValue("Reordered heading\n\nFirst paragraph");
    await form.getByRole("button", { name: lang === "uk" ? "Зберегти" : "Save", exact: true }).click();
    await expect.poll(() => writes.length).toBe(3);
    expect(writes[2].contentBlocks).toBeNull();
    expect(writes[2].contributorIds).toBeUndefined();
    expect(writes[2].posterImages).toEqual(posters.slice(0, 2));
    const savedArticle = page.getByRole("button", { name: new RegExp(`${lang === "uk" ? "Редагувати статтю" : "Edit article"}.*Media story`) });
    await savedArticle.click();
    const publish = form.getByRole("checkbox", { name: lang === "uk" ? "Опублікувати" : "Publish", exact: true });
    await expect(publish).not.toBeChecked();
    await publish.check();
    await form.getByRole("button", { name: lang === "uk" ? "Зберегти" : "Save", exact: true }).click();
    await expect.poll(() => writes.length).toBe(4);
    expect(writes[3].published).toBe(true);
    await expect(savedArticle.locator("..")).toContainText(lang === "uk" ? "Опубліковано" : "Published");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}

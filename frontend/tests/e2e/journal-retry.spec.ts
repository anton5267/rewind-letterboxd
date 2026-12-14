import { expect, test } from "@playwright/test";

for (const filter of ["category", "archive"] as const) {
  test(`Journal focuses its heading when clearing the last ${filter} filter removes the toolbar`, async ({ page }) => {
    await page.route("**/api/journal/articles**", route => route.fulfill({ json:
      new URL(route.request().url()).pathname.endsWith("/archive") ? [] : { content: [], totalPages: 0, totalElements: 0 },
    }));
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto(filter === "category" ? "/en/journal?category=News" : "/en/journal?year=2026&month=1");
    const category = page.getByRole("combobox");
    await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
    if (filter === "category") {
      await category.focus();
      await category.selectOption("");
    } else {
      await page.getByRole("button", { name: "Show all months", exact: true }).press("Enter");
    }
    await expect(page).toHaveURL("/en/journal");
    await expect(category).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Journal", exact: true })).toBeFocused();
  });
}

for (const width of [393, 1440]) {
  test(`Journal restores its category, archive month and page after reading an article at ${width}px`, async ({ page }) => {
    const article = {
      id: 21, slug: "archive-film-story", language: "en", category: "Interviews", title: "Archive film story",
      excerpt: null, creditLine: null, content: "An interview from the archive.", coverUrl: null, audioUrl: null,
      publishedAt: "2026-07-14T12:00:00Z",
    };
    const earlierStory = { ...article, id: 20, slug: "earlier-film-story", title: "Earlier film story" };
    const requests: URL[] = [];
    let articleUnavailable = false;
    await page.route("**/api/journal/articles**", route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith("/archive")) return route.fulfill({ json: [{ year: 2026, month: 7, articleCount: 22 }] });
      if (url.pathname.endsWith(article.slug)) {
        return articleUnavailable ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: article });
      }
      requests.push(url);
      return route.fulfill({ json: { content: [earlierStory, article], totalPages: 2, totalElements: 22 } });
    });

    await page.setViewportSize({ width, height: 900 });
    await page.goto("/en/journal");
    const main = page.getByRole("main");
    const category = main.getByRole("combobox");
    await category.selectOption("Interviews");
    const archive = main.getByRole("button", { name: /July 2026/ });
    await archive.click();
    await expect(archive).toHaveAttribute("aria-pressed", "true");
    const pagination = main.getByRole("navigation", { name: "Journal pages" });
    await pagination.getByRole("button", { name: "Next", exact: true }).click();
    await expect(pagination.getByRole("status")).toHaveText("Page 2 of 2");
    const filteredFeed = "/en/journal?category=Interviews&year=2026&month=7&page=1";
    const story = main.getByRole("heading", { name: article.title }).getByRole("link");
    await story.click();
    await expect(main.getByRole("heading", { level: 1, name: article.title })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(filteredFeed);
    await expect(pagination.getByRole("status")).toHaveText("Page 2 of 2");
    await expect(story).toBeFocused();
    await expect(story).toBeInViewport();
    await story.click();
    await expect(main.getByRole("heading", { level: 1, name: article.title })).toBeVisible();
    await page.reload();
    await expect(main.getByRole("heading", { level: 1, name: article.title })).toBeVisible();
    await main.getByRole("link", { name: "Journal", exact: true }).click();
    await expect(page).toHaveURL(filteredFeed);
    await expect(category).toHaveValue("Interviews");
    await expect(archive).toHaveAttribute("aria-pressed", "true");
    await expect(pagination.getByRole("status")).toHaveText("Page 2 of 2");
    await expect(story).toBeFocused();
    await expect(story).toBeInViewport();
    expect(Object.fromEntries(requests.at(-1)!.searchParams)).toMatchObject({ category: "Interviews", year: "2026", month: "7", page: "1" });

    articleUnavailable = true;
    await story.press("Enter");
    await expect(main.getByRole("alert")).toBeVisible();
    await main.getByRole("link", { name: "Journal", exact: true }).click();
    await expect(page).toHaveURL(filteredFeed);
    await expect(story).toBeFocused();
    await expect(story).toBeInViewport();

    await main.getByRole("button", { name: "Show all months" }).click();
    await expect(page).toHaveURL("/en/journal?category=Interviews");
    await expect(category).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(filteredFeed);
    await expect(pagination.getByRole("status")).toHaveText("Page 2 of 2");
  });
}

test("Journal feed Retry stays focused after a repeated failure and focuses content after recovery", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/journal/articles**", async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("/archive")) return route.fulfill({ json: [] });
    attempts++;
    if (attempts < 3) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
  });

  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto("/uk/journal");
  await expect(page.getByRole("alert")).toContainText("Не вдалося завантажити журнал.");
  const retry = page.getByRole("alert").getByRole("button", { name: "Спробувати ще" });
  await retry.focus();
  await retry.press("Enter");
  await expect.poll(() => attempts).toBe(2);
  const repeated = page.getByRole("alert").getByRole("button", { name: "Спробувати ще" });
  await expect(repeated).toBeFocused();
  await repeated.press("Enter");
  await expect.poll(() => attempts).toBe(3);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator('section[aria-labelledby="journal-content-title"]')).toBeFocused();
});

test("Journal archive Retry stays focused after a repeated failure and focuses the archive title after recovery", async ({ page }) => {
  let archiveAttempts = 0;
  await page.route("**/api/journal/articles**", async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (!pathname.endsWith("/archive")) return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
    archiveAttempts++;
    if (archiveAttempts < 3) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/en/journal");
  const archive = page.locator("aside[aria-labelledby='journal-archive-title']");
  const retry = archive.getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible();
  await retry.focus();
  await retry.press("Enter");
  await expect.poll(() => archiveAttempts).toBe(2);
  const repeated = archive.getByRole("button", { name: "Retry" });
  await expect(repeated).toBeFocused();
  await repeated.press("Enter");
  await expect.poll(() => archiveAttempts).toBe(3);
  const pageTitle = page.getByRole("heading", { name: "Journal", level: 1 });
  await expect(pageTitle).toBeFocused();
  await expect(pageTitle).toHaveCSS("outline-style", "solid");
});

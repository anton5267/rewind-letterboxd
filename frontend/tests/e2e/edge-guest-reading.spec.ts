import { expect, test } from "@playwright/test";

// The disposable PostgreSQL seed contains translations, an unpublished article
// and a review with a comment. All browser requests use the real local Edge API.
test.skip(!process.env.E2E_EDGE_LIST_TAG, "Requires the isolated Edge browser run.");

for (const [locale, width, title, body] of [
  ["uk", 393, "Переклад", "Український текст"],
  ["en", 1440, "Translated", "English text"],
] as const) {
  test(`isolated Edge journal and search preserve the selected translation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 852 });
    const main = page.getByRole("main");
    const archive = `/${locale}/journal?year=2025&month=3`;
    await page.goto(archive);
    const story = main.getByRole("heading", { name: title, exact: true }).getByRole("link");
    await expect(story).toBeVisible();
    await expect(main.getByText("Чернетка")).toHaveCount(0);
    const cover = main.locator(`article > a[href="/${locale}/journal/translated"]`).first();
    await cover.click();
    await expect(main.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(main.getByText(body, { exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(archive);
    await expect(story).toBeFocused();
    await expect(story).toBeInViewport();

    const search = `/${locale}/search?q=${encodeURIComponent(title)}&tab=journal`;
    await page.goto(search);
    const result = main.locator('a[id^="global-search-journal-"]').filter({ hasText: title });
    await result.click();
    await expect(main.getByText(body, { exact: true })).toBeVisible();
    await main.locator(`a[href^="/${locale}/search?"]:visible`).first().click();
    await expect(page).toHaveURL(search);
    await expect(result).toBeFocused();
    await expect(result).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test(`isolated Edge review search opens the public comment and returns at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 852 });
    const search = `/${locale}/search?q=owner&tab=reviews`;
    await page.goto(search);
    const result = page.locator("#global-search-review-1");
    await expect(result).toHaveText("owner review");
    await result.click();
    const main = page.getByRole("main");
    await expect(main.getByText("owner review", { exact: true })).toBeVisible();
    await main.locator("#review-comments-1 > button").click();
    await expect(main.getByText("owner comment", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await main.locator(`a[href^="/${locale}/search?"]:visible`).first().click();
    await expect(page).toHaveURL(search);
    await expect(result).toBeFocused();
    await expect(result).toBeInViewport();
  });
}

import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

const sourcePosterUrls = Array.from({ length: 20 }, (_, index) =>
  `https://fixtures.rewind.invalid/tagged-lists/poster-${String(index + 1).padStart(2, "0")}.jpg`,
);
const sourceListTitles = [
  "Top 250 Narrative Feature Films",
  "Definition of girly classics",
  "Feeling lost in your 20’s",
  "Classic movies for beginners.",
];

async function expectSourcePosterStack(card: ReturnType<Page["locator"]>, listIndex: number) {
  const posters = card.locator('[role="img"] img');
  await expect(posters).toHaveCount(5);
  await expect.poll(() => posters.evaluateAll(images => images.map(image => image.getAttribute("src")))).toEqual(sourcePosterUrls.slice(listIndex * 5, listIndex * 5 + 5));
  await expect.poll(() => posters.evaluateAll(images => images.every(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
}

const createLists = (count: number) => Array.from({ length: count }, (_, index) => ({
  id: 991100 + index,
  name: sourceListTitles[index] ?? `Tagged list ${index + 1}`,
  description: "A long description that confirms the desktop card can grow with its content while keeping the poster rail and real metadata in place.",
  ownerId: 991200 + index,
  ownerUsername: `tagged-member-${index}`,
  itemCount: 25 - index,
  likeCount: 296 - index,
  tags: ["api"],
  previewMovies: Array.from({ length: 5 }, (_, movieIndex) => ({
    id: 991300 + index * 10 + movieIndex,
    title: `Preview film ${movieIndex + 1}`,
    photoUrl: sourcePosterUrls[index * 5 + movieIndex] ?? null,
    releaseDate: null,
    rating: null,
  })),
}));

async function mockTaggedLists(page: Page) {
  await page.route(/^https:\/\/fixtures\.rewind\.invalid\/tagged-lists\/poster-\d+\.jpg$/, route => {
    const filename = new URL(route.request().url()).pathname.split("/").at(-1)!;
    const index = Number(filename.match(/poster-(\d+)/)?.[1] ?? 0);
    return index >= 1 && index <= 20 ? route.fulfill({
      path: path.resolve(process.cwd(), `tests/e2e/fixtures/popular-lists-figma/desktop/${String(index).padStart(2, "0")}.jpg`),
      contentType: "image/jpeg",
    }) : route.abort();
  });
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === "/api/tags/popular") return route.fulfill({ json: [] });
    if (url.pathname === "/api/search/global") {
      const empty = { content: [], totalElements: 0 };
      return route.fulfill({ json: {
        films: { ...empty, totalPages: 0, number: 0, size: 12 },
        users: empty,
        lists: empty,
        tags: [{ id: 21, name: "API", slug: "api" }],
        people: [],
        reviews: empty,
        journal: empty,
      } });
    }
    if (url.pathname === "/api/lists/public") {
      const size = Number(url.searchParams.get("size"));
      return route.fulfill({ json: { content: createLists(size), totalPages: 3, totalElements: 12, number: 0, size } });
    }
    if (url.pathname === "/api/lists/public/991100") {
      const [list] = createLists(1);
      return route.fulfill({ json: { ...list, movies: list.previewMovies } });
    }
    return route.fulfill({ status: 404, json: {} });
  });
}

for (const { lang, width, searchLabel, nextLabel, collectionsLabel } of [
  { lang: "en", width: 320, searchLabel: "Search", nextLabel: "Next", collectionsLabel: "Collections" },
  { lang: "uk", width: 393, searchLabel: "Пошук", nextLabel: "Далі", collectionsLabel: "Добірки" },
  { lang: "en", width: 1440, searchLabel: "Search", nextLabel: "Next", collectionsLabel: "Collections" },
]) {
  test(`public list returns through tagged Lists page 2 to the same search at ${width}px`, async ({ page }) => {
    await mockTaggedLists(page);
    await page.setViewportSize({ width, height: 900 });
    const searchHref = `/${lang}/search?q=api&tab=tags`;
    await page.goto(searchHref);
    const result = page.getByRole("tabpanel").getByRole("link", { name: "API", exact: true });
    await result.click();
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: sourceListTitles[0] })).toBeVisible();
    if (width >= 768) {
      const pagination = main.getByRole("navigation", { name: "Public list pages" });
      await expect(pagination.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute("aria-current", "page");
      await pagination.getByRole("button", { name: "Page 2", exact: true }).press("Enter");
      await expect(pagination.getByRole("button", { name: "Page 2", exact: true })).toHaveAttribute("aria-current", "page");
    } else {
      await main.getByRole("button", { name: nextLabel, exact: true }).click();
    }
    await expect(page).toHaveURL(url => url.searchParams.get("page") === "2" && url.searchParams.get("tag") === "api");
    const discoveryHref = page.url();
    const card = main.getByRole("article").filter({ has: page.getByRole("heading", { name: sourceListTitles[0] }) });
    await card.getByRole("heading").getByRole("link", { name: sourceListTitles[0], exact: true }).click();
    await expect(main.getByRole("heading", { level: 1, name: sourceListTitles[0] })).toBeVisible();
    await main.getByRole("link", { name: collectionsLabel, exact: true }).click({ timeout: 5000 });
    await expect(page).toHaveURL(discoveryHref);
    await expect(card).toBeVisible();
    const back = main.getByRole("link", { name: searchLabel, exact: true });
    await expect(back).toHaveAttribute("href", searchHref, { timeout: 5000 });
    await back.click();
    await expect(page).toHaveURL(url => url.pathname + url.search === searchHref);
    await expect(result).toBeVisible();
    await expect(result).toBeFocused();
  });

  test(`a failed public list can return through tagged Lists to search at ${width}px`, async ({ page }) => {
    await mockTaggedLists(page);
    const detailEndpoint = "/api/lists/public/991100";
    await page.route(`**${detailEndpoint}`, route => route.fulfill({ status: 503, json: {} }));
    await page.setViewportSize({ width, height: 900 });
    const searchHref = `/${lang}/search?q=api&tab=tags`;
    await page.goto(searchHref);
    const result = page.getByRole("tabpanel").getByRole("link", { name: "API", exact: true });
    await result.click();
    const main = page.getByRole("main");
    const listLink = main.getByRole("heading", { name: sourceListTitles[0] }).getByRole("link");
    await expect(listLink).toBeVisible();
    const discoveryHref = page.url();
    await listLink.click();

    const alert = main.getByRole("alert");
    await expect(alert).toBeVisible();
    const retry = alert.getByRole("button");
    const alertBox = await alert.boundingBox();
    const retryBox = await retry.boundingBox();
    expect(retryBox!.x + retryBox!.width).toBeLessThanOrEqual(alertBox!.x + alertBox!.width);
    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === detailEndpoint && response.status() === 503),
      retry.click(),
    ]);
    await expect(retry).toBeFocused();
    await main.getByRole("link", { name: collectionsLabel, exact: true }).click({ timeout: 5000 });
    await expect(page).toHaveURL(discoveryHref);
    await main.getByRole("link", { name: searchLabel, exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname + url.search === searchHref);
    await expect(result).toBeVisible();
  });
}

for (const source of ["toolbar", "empty message"] as const) {
  test(`clearing a tagged filter from the ${source} focuses Recent lists`, async ({ page }) => {
    await mockTaggedLists(page);
    await page.route(url => url.pathname === "/api/lists/public" && url.searchParams.has("tag"), route =>
      route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0, size: 3 } }));
    await page.setViewportSize({ width: source === "toolbar" ? 393 : 1440, height: 852 });
    await page.goto("/en/lists/discover?feed=recent&tag=api");
    await expect(page.getByText("There are no lists for this tag yet.", { exact: true })).toBeVisible();
    const region = source === "toolbar" ? page.locator('[class*="taggedToolbar"]') : page.locator('section[aria-labelledby="lists-grid-heading"]');
    await region.getByRole("link", { name: "Clear filter", exact: true }).press("Enter");
    await expect(page).toHaveURL(url => url.search === "?feed=recent");
    await expect(page.getByRole("heading", { name: "Recent lists", level: 1, exact: true })).toBeFocused();
  });
}

test("tagged Lists follows the desktop READY hero and card anchors", async ({ page }) => {
  await mockTaggedLists(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const response = page.waitForResponse(item => {
    const url = new URL(item.url());
    return url.pathname === "/api/lists/public" && url.searchParams.get("tag") === "api";
  });
  await page.goto("/en/lists/discover?feed=recent&tag=api");
  const apiResponse = await response;
  expect(apiResponse.ok()).toBe(true);
  expect(new URL(apiResponse.url()).searchParams.get("size")).toBe("4");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");

  const main = page.getByRole("main");
  const hero = main.locator('section[class*="taggedHero"]');
  const heroBox = await hero.boundingBox();
  expect(heroBox?.x).toBeCloseTo(0, 0);
  expect(heroBox?.y).toBeCloseTo(0, 0);
  expect(heroBox?.width).toBeCloseTo(1440, 0);
  expect(heroBox?.height).toBeCloseTo(278, 0);
  await expect(hero.locator('a[class*="taggedSearch"]')).toBeHidden();

  const cards = main.locator('section[aria-labelledby="lists-grid-heading"] article');
  await expect(cards).toHaveCount(4);
  for (let index = 0; index < 4; index += 1) await expectSourcePosterStack(cards.nth(index), index);
  const cardBox = await cards.first().boundingBox();
  expect(cardBox?.x).toBeCloseTo(120, 0);
  expect(cardBox?.y).toBeCloseTo(380, 0);
  expect(cardBox?.width).toBeCloseTo(1200, 0);
  expect(cardBox?.height).toBeCloseTo(339, 0);
  expect((await cards.nth(1).boundingBox())?.y).toBeCloseTo(756, 0);
  const posterBox = await cards.first().locator('a[class*="taggedPosterLink"]').boundingBox();
  expect(posterBox?.x).toBeCloseTo(154, 0);
  expect(posterBox?.width).toBeCloseTo(446, 0);
  expect(posterBox?.height).toBeCloseTo(260, 0);
  await expect(cards.first().locator('a[class*="taggedPosterLink"] > div > div')).toHaveCount(5);
  await expect(cards.first().locator('p[class*="taggedMeta"]')).toContainText("tagged-member-0");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  const sourceFooterY = await page.locator("footer").evaluate(element => element.getBoundingClientRect().top + window.scrollY);
  const sourcePaginationY = await page.locator('nav[aria-label="Public list pages"]').evaluate(element => element.getBoundingClientRect().top + window.scrollY);
  const sourcePageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log(`TAGGED_PAGE_BOTTOM ${JSON.stringify({ sourcePaginationY, sourceFooterY, sourcePageHeight })}`);
  expect(sourcePaginationY).toBeCloseTo(1934, 0);
  expect(sourceFooterY).toBeCloseTo(2123, 0);
  expect(sourcePageHeight).toBe(2388);
  const captureDir = path.resolve(process.cwd(), "../artifacts/visual-audit-20261127/tagged-lists-desktop");
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: path.join(captureDir, "rewind-tagged-lists-en-desktop-1440.png"), fullPage: true });
});

test("tagged Lists follows the phone READY toolbar, card and bottom navigation anchors", async ({ page }) => {
  await mockTaggedLists(page);
  await page.setViewportSize({ width: 393, height: 1055 });
  const response = page.waitForResponse(item => {
    const url = new URL(item.url());
    return url.pathname === "/api/lists/public" && url.searchParams.get("tag") === "api";
  });
  await page.goto("/uk/lists/discover?feed=recent&tag=api");
  const apiResponse = await response;
  expect(apiResponse.ok()).toBe(true);
  expect(new URL(apiResponse.url()).searchParams.get("size")).toBe("3");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");

  const main = page.getByRole("main");
  await expect(page.locator('header a[class*="logo"]')).toBeHidden();
  await expect(page.locator('header button[class*="menuToggle"]')).toBeHidden();
  await expect(page.locator('header nav[class*="mobileNav"]')).toBeVisible();
  const heroBox = await main.locator('section[class*="taggedHero"]').boundingBox();
  expect(heroBox?.x).toBeCloseTo(0, 0);
  expect(heroBox?.width).toBeCloseTo(393, 0);
  expect(heroBox?.height).toBeCloseTo(163, 0);
  const toolbar = main.locator('div[class*="taggedToolbar"]');
  await expect(toolbar.locator('a[class*="taggedBack"]')).toBeVisible();
  await expect(toolbar.locator('a[class*="taggedFilter"]')).toBeVisible();
  const searchBox = await toolbar.locator('a[class*="taggedSearch"]').boundingBox();
  expect(searchBox?.width).toBeCloseTo(361, 0);

  const cards = main.locator('section[aria-labelledby="lists-grid-heading"] article');
  await expect(cards).toHaveCount(3);
  for (let index = 0; index < 3; index += 1) await expectSourcePosterStack(cards.nth(index), index);
  const cardBox = await cards.first().boundingBox();
  expect(cardBox?.x).toBeCloseTo(10, 0);
  expect(cardBox?.y).toBeCloseTo(270, 0);
  expect(cardBox?.width).toBeCloseTo(361, 0);
  expect(cardBox?.height).toBeCloseTo(189, 0);
  const posterBox = await cards.first().locator('a[class*="taggedPosterLink"]').boundingBox();
  expect(posterBox?.x).toBeCloseTo(28, 0);
  expect(posterBox?.width).toBeCloseTo(325, 0);
  expect(posterBox?.height).toBeCloseTo(116, 0);
  await expect(cards.first().locator('a[class*="taggedPosterLink"] > div > div')).toHaveCount(5);
  const sourceTitleCardBox = await cards.nth(1).boundingBox();
  expect(sourceTitleCardBox?.height).toBeCloseTo(189, 0);
  await expect(main.locator("#lists-grid-heading")).toContainText("api");
  const pagination = main.locator('nav[class*="pagination"]');
  await expect(pagination).toBeVisible();
  const [previous, next] = await pagination.getByRole("button").all();
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();
  for (const button of [previous, next]) {
    await expect(button).toHaveCSS("border-radius", "37px");
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await previous.evaluate(button => getComputedStyle(button, "::before").backgroundImage)).toContain("profile-pronoun-back.png");
  expect(await next.evaluate(button => getComputedStyle(button, "::after").backgroundImage)).toContain("profile-pronoun-back.png");
  const back = toolbar.locator('a[class*="taggedBack"]');
  if (test.info().project.name.startsWith("Android")) {
    const focusStops: string[] = [];
    for (let index = 0; index < 12; index += 1) {
      await page.keyboard.press("Tab");
      if (await back.evaluate(link => link === document.activeElement)) break;
      focusStops.push(await page.locator(":focus").evaluateAll(elements =>
        elements.map(element => element.getAttribute("aria-label") ?? element.textContent?.trim() ?? "").join(", "),
      ));
    }
    await expect(back, `Tab focus order: ${focusStops.join(" → ")}`).toBeFocused();
    expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineWidth)).not.toBe("0px");
  } else {
    // iOS Safari emulation has no physical keyboard; verify the phone control
    // still accepts focus without treating touch emulation as a keyboard test.
    await back.focus();
    await expect(back).toBeFocused();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
});

test("tagged Lists stays contained through intermediate widths and both locales", async ({ page }) => {
  await mockTaggedLists(page);
  for (const lang of ["uk", "en"] as const) {
    for (const width of [320, 393, 600, 720, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const response = page.waitForResponse(item => {
        const url = new URL(item.url());
        return url.pathname === "/api/lists/public" && url.searchParams.get("tag") === "api";
      });
      await page.goto(`/${lang}/lists/discover?feed=recent&tag=api`);
      expect((await response).ok(), `${lang} ${width}px tagged API response`).toBe(true);
      await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
      const layout = await page.evaluate(() => {
        const card = document.querySelector<HTMLElement>('main [aria-labelledby="lists-grid-heading"] article');
        const rect = card?.getBoundingClientRect();
        const logo = document.querySelector<HTMLElement>('header [class*="logo"]');
        const nav = document.querySelector<HTMLElement>('header nav[class*="mobileNav"]');
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          cardX: rect?.x ?? -1,
          cardWidth: rect?.width ?? 0,
          headerLogo: logo ? getComputedStyle(logo).display !== "none" : false,
          bottomNavigation: nav ? getComputedStyle(nav).display !== "none" : false,
        };
      });
      expect(layout.overflow, `${lang} tagged route must not overflow at ${width}px`).toBeLessThanOrEqual(1);
      expect(layout.cardWidth).toBeGreaterThan(0);
      if (width < 768) {
        expect(layout.headerLogo).toBe(false);
        expect(layout.bottomNavigation).toBe(true);
      } else {
        expect(layout.headerLogo).toBe(true);
      }
      expect(layout.cardX).toBeGreaterThanOrEqual(0);
    }
  }
});

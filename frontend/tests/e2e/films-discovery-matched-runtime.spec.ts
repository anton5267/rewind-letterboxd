import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const makeFilmPage = () => ({
  content: Array.from({ length: 6 }, (_, index) => ({
    id: 88001 + index,
    title: `Design fixture film ${index + 1}`,
    releaseDate: "2024-02-29",
    rating: 4.7,
    photoUrl: `https://images.example.invalid/films-discovery/popular-${String(index + 1).padStart(2, "0")}.png`,
  })),
  totalPages: 1,
  totalElements: 6,
  number: 0,
  size: 6,
});

const makeReviews = (count: number, withMoviePosters = false) => ({
  content: Array.from({ length: count }, (_, index) => ({
    id: 88101 + index,
    movieId: 88201 + index,
    movieTitle: `Design review film ${index + 1}`,
    userId: 88301 + index,
    username: `reviewer-${index + 1}`,
    content: "A short fixture review for matched responsive geometry.",
    rating: 4,
    createdAt: "2026-10-18T12:30:00Z",
    moviePhotoUrl: withMoviePosters ? `https://images.example.invalid/films-discovery/recent-${String(index + 1).padStart(2, "0")}.png` : null,
    userAvatarUrl: `https://images.example.invalid/films-discovery/avatar-${String((index % 4) + 1).padStart(2, "0")}.png`,
  })),
  totalPages: 1,
  totalElements: count,
  number: 0,
  size: count,
});

const makeCrewLists = () => ({
  content: [{
    id: 88401,
    name: "Crew choice fixture",
    description: "Team-curated films",
    ownerId: 88402,
    ownerUsername: "rewind",
    tags: [],
    likeCount: 3,
    itemCount: 4,
    previewMovies: Array.from({ length: 8 }, (_, index) => ({
      id: 88410 + index,
      title: `Crew pick film ${index + 1}`,
      releaseDate: "2025-01-01",
      rating: 4.5,
      photoUrl: `https://images.example.invalid/films-discovery/crew-${String(index + 1).padStart(2, "0")}.png`,
    })),
  }],
  totalPages: 1,
  totalElements: 1,
  number: 0,
  size: 6,
});

const near = (actual: number | undefined, expected: number) => {
  expect(actual).toBeDefined();
  expect(Math.abs(actual! - expected)).toBeLessThan(1.1);
};

test("watched film count uses the correct English and Ukrainian plural forms", async ({ page }) => {
  let count = 1;
  await page.route("**/api/stats/watched-films", route => route.fulfill({ json: { count } }));

  const watchedCount = page.getByTestId("films-watched-count");
  await page.goto("/en/films/discover");
  await expect(watchedCount).toHaveText("1 film watched");

  count = 2;
  await page.reload();
  await expect(watchedCount).toHaveText("2 films watched");

  count = 0;
  await page.reload();
  await expect(watchedCount).toHaveText("0 films watched");

  const ukrainianCases = [
    [1, "1 фільм переглянуто"],
    [2, "2 фільми переглянуто"],
    [5, "5 фільмів переглянуто"],
    [11, "11 фільмів переглянуто"],
    [21, "21 фільм переглянуто"],
  ] as const;
  for (const [value, expected] of ukrainianCases) {
    count = value;
    await page.goto("/uk/films/discover");
    await expect(watchedCount).toHaveText(expected);
  }
});

test("Films Discovery matches current desktop and phone READY anchors", async ({ page }, testInfo) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "films-discovery-layout" } }));
  await page.route("**/api/*/unread-count", route => route.fulfill({ json: { count: 0 } }));
  await page.route("**/api/movies/search**", route => route.fulfill({ json: makeFilmPage() }));
  await page.route("**/api/genres", route => route.fulfill({ json: [{ id: 2, name: "Science Fiction" }] }));
  await page.route("**/api/reviews/recent**", route => route.fulfill({ json: makeReviews(8, true) }));
  await page.route("**/api/reviews/popular**", route => route.fulfill({ json: makeReviews(4) }));
  await page.route("**/api/lists/public/team**", route => route.fulfill({ json: makeCrewLists() }));
  await page.route("**/api/stats/watched-films", route => route.fulfill({ json: { count: 3_108_812_335 } }));
  await page.route("https://images.example.invalid/films-discovery/**", route => {
    const fileName = new URL(route.request().url()).pathname.split("/").at(-1);
    return route.fulfill({
      path: resolve(process.cwd(), "tests/e2e/fixtures/films-discovery-figma", fileName ?? "missing.png"),
      contentType: "image/png",
    });
  });

  await page.setViewportSize({ width: 1440, height: 2722 });
  await page.goto("/uk/films/discover");
  await expect(page.locator("main")).toHaveAttribute("aria-busy", "false");
  const headings = {
    popular: page.getByRole("heading", { level: 2, name: "Популярні фільми" }),
    recent: page.getByRole("heading", { level: 2, name: "Щойно переглянули…" }),
    reviews: page.getByRole("heading", { level: 2, name: "Популярні огляди цього тижня" }),
    crew: page.getByRole("heading", { level: 2, name: "Добірки команди" }),
  };
  await expect(page.getByRole("heading", { level: 2, name: "Вибір команди" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: "Добірки команди" })).toBeVisible();
  const watchedCount = page.getByTestId("films-watched-count");
  await expect(watchedCount).toBeVisible();
  expect((await watchedCount.innerText()).replace(/\s/g, " ")).toBe("3 108 812 335 фільмів переглянуто");
  const contrastAudit = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  expect(contrastAudit.violations).toEqual([]);
  await expect(page.getByRole("link", { name: "Crew pick film 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Crew pick film 8" })).toBeVisible();
  await expect(page.locator('main header select[aria-label="Жанр"]')).toBeEnabled();

  const popularSection = headings.popular.locator("xpath=ancestor::section[1]");
  const recentSection = headings.recent.locator("xpath=ancestor::section[1]");
  const reviewsSection = headings.reviews.locator("xpath=ancestor::section[1]");
  const crewSection = headings.crew.locator("xpath=ancestor::section[1]");
  near((await headings.popular.boundingBox())?.y, 432);
  near((await popularSection.locator("ol > li a").first().boundingBox())?.y, 514);
  const popularPosterImages = popularSection.locator("ol > li a img");
  await expect(popularPosterImages).toHaveCount(6);
  for (const image of await popularPosterImages.all()) {
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  const recentPosterImages = recentSection.locator('[class*="railPoster"] img');
  await expect(recentPosterImages).toHaveCount(8);
  for (const image of await recentPosterImages.all()) {
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  const reviewAvatars = reviewsSection.locator('[class*="reviewAvatar"] img');
  await expect(reviewAvatars).toHaveCount(4);
  for (const image of await reviewAvatars.all()) {
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  const crewPosterImages = crewSection.locator('[class*="railPoster"] img');
  await expect(crewPosterImages).toHaveCount(8);
  for (const image of await crewPosterImages.all()) {
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  near((await recentSection.boundingBox())?.y, 944);
  near((await headings.recent.boundingBox())?.y, 962);
  near((await recentSection.locator('a[class*="railPoster"]').first().boundingBox())?.y, 1044);
  near((await reviewsSection.boundingBox())?.y, 1309);
  near((await headings.reviews.boundingBox())?.y, 1327);
  near((await reviewsSection.locator("article").first().boundingBox())?.y, 1409);
  near((await headings.crew.boundingBox())?.y, 2035);
  near((await crewSection.locator('a[class*="railPoster"]').first().boundingBox())?.y, 2117);
  await expect(crewSection.locator('a[class*="railPoster"]')).toHaveCount(8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);

  const captureDirectory = resolve(process.cwd(), "../artifacts/visual-audit-20261102/films-discovery-platform-emulation");
  await mkdir(captureDirectory, { recursive: true });
  const platform = testInfo.project.name.includes("iOS") ? "ios-webkit" : testInfo.project.name.includes("Android") ? "android-chromium" : "desktop-chromium";
  await page.screenshot({ path: resolve(captureDirectory, `${platform}-uk-desktop-1440.png`), fullPage: false });

  await page.setViewportSize({ width: 393, height: 1235 });
  await expect(page.locator("main")).toHaveAttribute("aria-busy", "false");
  await expect(watchedCount).toBeHidden();
  for (const heading of [headings.recent, headings.reviews, headings.crew]) {
    const typography = await heading.evaluate(element => {
      const style = getComputedStyle(element);
      return { fontSize: style.fontSize, lineHeight: style.lineHeight };
    });
    expect(typography, `Mobile READY heading typography for ${await heading.innerText()}`).toEqual({ fontSize: "14px", lineHeight: "15.68px" });
  }
  near((await popularSection.locator("ol > li a").first().boundingBox())?.y, 168);
  near((await recentSection.boundingBox())?.y, 388);
  near((await headings.recent.boundingBox())?.y, 396);
  near((await recentSection.locator('a[class*="railPoster"]').first().boundingBox())?.y, 436);
  near((await reviewsSection.boundingBox())?.y, 587);
  near((await headings.reviews.boundingBox())?.y, 595);
  near((await reviewsSection.locator("article").nth(0).boundingBox())?.y, 635);
  near((await reviewsSection.locator("article").nth(1).boundingBox())?.y, 784);
  near((await headings.crew.boundingBox())?.y, 952);
  near((await crewSection.locator('a[class*="railPoster"]').first().boundingBox())?.y, 992);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
  await page.screenshot({ path: resolve(captureDirectory, `${platform}-uk-phone-393.png`), fullPage: false });

  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
  for (const width of [320, 600, 720, 768, 1024]) {
    await page.setViewportSize({ width, height: 852 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  expect(pageErrors).toEqual([]);
});

test("Films Discovery omits the watched-film metric when the public stats request fails", async ({ page }) => {
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "films-discovery-stats-error" } }));
  await page.route("**/api/*/unread-count", route => route.fulfill({ json: { count: 0 } }));
  await page.route("**/api/movies/search**", route => route.fulfill({ json: makeFilmPage() }));
  await page.route("**/api/genres", route => route.fulfill({ json: [{ id: 2, name: "Science Fiction" }] }));
  await page.route("**/api/reviews/recent**", route => route.fulfill({ json: makeReviews(8) }));
  await page.route("**/api/reviews/popular**", route => route.fulfill({ json: makeReviews(4) }));
  await page.route("**/api/lists/public/team**", route => route.fulfill({ json: makeCrewLists() }));
  await page.route("**/api/stats/watched-films", route => route.fulfill({ status: 503, json: { message: "Unavailable" } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/films/discover");
  await expect(page.locator("main")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("heading", { level: 2, name: "Just reviewed…" })).toBeVisible();
  await expect(page.getByTestId("films-watched-count")).toHaveCount(0);
});

import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const interviewFeed = [
  ["Imperial Wasteland", "As acclaimed British filmmaker Steve McQueen prepares his next historical epic, Brandon Streussnig discusses cinema as a tool against empire and the politics of scale.", "Sulyma Bohdan", "2026-01-09T12:00:00Z"],
  ["Funny Papers", "American writer-director Greta Gerwig talks to Mia Lee Vicino about balancing comedy and melancholy, crafting emotionally layered female characters, and drawing inspiration from classic Hollywood physical comedy. From screwball rhythms to quiet moments of reflection, Gerwig discusses how humor can coexist with sincerity and emotional weight.", "Anna Petrova", "2026-01-06T12:00:00Z"],
  ["I’m With the Band", "With his new memoir now on shelves, Cameron Crowe invites Brian Formo into a wide-ranging conversation about a life shaped by music and movies. From the cultural afterlife of his most quoted films to the power of perfectly timed needle drops, the writer-director reflects on how soundtracks, fandom, and personal memory continue to define his work.", "Rewind Crew", "2025-12-29T12:00:00Z"],
  ["To Build A Home", "Norwegian filmmaker Joachim Trier speaks with Ella Kemp about the emotional architecture of his latest film, exploring family, intimacy, and the quiet tensions that define domestic life. Trier opens up about collaboration across art forms and how literature, music, and visual art inform his search for emotional clarity and honesty on screen.", "Alex Goncharenko", "2025-12-26T12:00:00Z"],
  ["Narrative Justice", "French-Tunisian director Kaouther Ben Hania talks to Mia Lee Vicino about audience engagement, ethical storytelling, and the responsibility of filmmakers working with real-world trauma. She reflects on how cinema can transform feelings of powerlessness into collective attention, and why form and empathy matter as much as message.", "Anna Petrova", "2025-12-19T12:00:00Z"],
] as const;

const podcastFeed = [
  ["International Feature Spotlight with Juliette Binoche", "Bonjour! The Best in Show team turns to the International Feature conversation with Brian, Juliette Binoche and Trần Anh Hùng on their collaboration The Taste of Things.", "Sulyma Bohdan", "2024-02-09T12:00:00Z"],
  ["Sundance highlights and period detail with Oscar nominee Jacqueline West", "This week, the Best in Show crew is joined by Rewind’s East Coast correspondent Adesola Thomas to break down standout titles from the Park City festival, including the explosive Irish-language rap musical Kneecap, the intimate family drama In the Summers, and the tender coming-of-age story Dìdi.", "Anna Petrova", "2024-02-02T12:00:00Z"],
  ["2024 Oscar nominations and an animation deep dive with the Spider-Verse directors", "The 96th Academy Award nominations have landed, and the Best in Show team has plenty to debate and celebrate. From overlooked performances to well-earned recognitions, the conversation is lively and opinionated.", "Rewind Crew", "2024-01-26T12:00:00Z"],
  ["Soundscapes from frozen landscapes, war zones, and unsettling interiors", "As major awards nominations roll in, Mia and Gemma are joined by London Editor Ella Kemp to vent, analyze, and question some surprising omissions. The episode then dives into the often-unseen craft of sound design, featuring conversations with Johnnie Burn of The Zone of Interest and Poor Things.", "Alex Goncharenko", "2024-01-19T12:00:00Z"],
  ["The 2023 cinema wrap-up spectacular", "The Rewind team raises a glass and looks back on the films that defined 2023. From community ratings and standout titles across genres and regions to personal viewing habits and unexpected trends, this roundtable celebrates a year of moviegoing before turning its gaze toward 2024 and the filmmakers and performances poised to shape the months ahead.", "Anna Petrova", "2024-01-12T12:00:00Z"],
] as const;

const communityFeed = [
  ["First Time’s the Charm", "First Time’s the Charm. Rwind contributors revisit the thrill of cinematic discovery, sharing American and European classics they experienced for the first time in 2025.", "Sulyma Bohdan", "2025-12-20T12:00:00Z"],
  ["’Tis The Season", "To mark the approach of winter break, the Rwind community turns to well-known American and European films that capture the many moods of the season.", "Anna Petrova", "2025-12-02T12:00:00Z"],
  ["Unconditional Power", "This feature looks back at towering screen performances from American and European cinema, celebrating actors whose presence alone commands attention.", "Rewind Crew", "2025-11-18T12:00:00Z"],
  ["Cruise Control", "Few modern movie stars have navigated genre, image, and longevity as successfully as Tom Cruise. The Rwind community revisits his most celebrated performances.", "Alex Goncharenko", "2025-11-14T12:00:00Z"],
  ["Divine Diane", "This piece explores the many personas of Diane Keaton, one of American cinema’s most distinctive and influential performers.", "Anna Petrova", "2025-10-17T12:00:00Z"],
] as const;

const communityCoverFiles = [
  "community/community-first-time.png",
  "community/community-tis-the-season.png",
  "community/community-unconditional-power.png",
  "community/community-cruise-control.png",
  "community/community-divine-diane.png",
] as const;

const podcastCoverFiles = [
  "podcast/podcast-international-feature.png",
  "podcast/podcast-sundance.png",
  "podcast/podcast-oscar-nominations-1.png",
  "podcast/podcast-oscar-nominations-2.png",
  "podcast/podcast-oscar-nominations-3.png",
  "podcast/podcast-soundscapes.png",
  "podcast/podcast-year-wrap.png",
] as const;

const communityPosterFilesByArticle = [
  ["community/posters/community-first-lawrence.png", "community/posters/community-first-casablanca.png"],
  ["community/posters/community-tis-elf.png", "community/posters/community-tis-love-actually.png", "community/posters/community-tis-home-alone.png"],
  ["community/posters/community-unconditional-1.png", "community/posters/community-unconditional-2.png", "community/posters/community-unconditional-3.png"],
  ["community/posters/community-cruise-jerry-maguire.png", "community/posters/community-cruise-mission-impossible.png", "community/posters/community-cruise-top-gun.png"],
  ["community/posters/community-diane-somethings-gotta-give.png", "community/posters/community-diane-manhattan.png", "community/posters/community-diane-annie-hall.png"],
] as const;

const podcastPosterFilesByArticle = [
  ["podcast/posters/podcast-feature-intouchables.png", "podcast/posters/podcast-feature-perfect-days.png"],
  ["podcast/posters/podcast-sundance-florida-project.png", "podcast/posters/podcast-sundance-didi.png", "podcast/posters/podcast-sundance-kneecap.png"],
  ["podcast/posters/podcast-oscars-storyboards.png", "podcast/posters/podcast-oscars-toy-story.png", "podcast/posters/podcast-oscars-spider-verse.png"],
  ["podcast/posters/podcast-soundscapes-zone-of-interest.png", "podcast/posters/podcast-soundscapes-society-of-snow.png", "podcast/posters/podcast-soundscapes-poor-things.png"],
  ["podcast/posters/podcast-wrap-spider-verse.png", "podcast/posters/podcast-wrap-barbie.png", "podcast/posters/podcast-wrap-oppenheimer.png"],
] as const;

const interviewCoverFiles = [
  "interview-cover-01.png",
  "interview-cover-02.png",
  "interview-cover-03.png",
  "interview-cover-04.png",
  "interview-cover-05.png",
] as const;

const interviewPosterFilesByArticle = [
  ["interview-poster-01-1.png", "interview-poster-01-2.png"],
  ["interview-poster-02-1.png", "interview-poster-02-2.png", "interview-poster-02-3.png"],
  ["interview-poster-03-1.png", "interview-poster-03-2.png", "interview-poster-03-3.png"],
  ["interview-poster-04-1.png", "interview-poster-04-2.png", "interview-poster-04-3.png"],
  ["interview-poster-05-1.png", "interview-poster-05-2.png", "interview-poster-05-3.png"],
] as const;

const platformCoverFilesByArticle = [
  ["platform-cover-01-left.png", "platform-cover-01-center.png", "platform-cover-01-right.png"],
  ["platform-cover-02.png"],
  ["platform-cover-03.png"],
  ["platform-cover-04.png"],
  ["platform-cover-05.png"],
] as const;

const platformPosterFilesByArticle = [
  ["platform-poster-01-1.png", "platform-poster-01-2.png", "platform-poster-01-3.png"],
  ["platform-poster-02-1.png", "platform-poster-02-2.png", "platform-poster-02-3.png"],
  ["platform-poster-03-1.png", "platform-poster-03-2.png", "platform-poster-03-3.png"],
  ["platform-poster-04-1.png", "platform-poster-04-2.png", "platform-poster-04-3.png"],
  ["platform-poster-05-1.png", "platform-poster-05-2.png", "platform-poster-05-3.png"],
] as const;

const mixedCoverFilesByArticle = [
  ["mixed-cover-01-left.png", "mixed-cover-01-center.png", "mixed-cover-01-right.png"],
  ["mixed-cover-02.png"],
  ["mixed-cover-03.png"],
  ["mixed-cover-04-year.svg"],
  ["mixed-cover-05-left.png", "mixed-cover-05-center.png", "mixed-cover-05-right.png"],
] as const;

const mixedPosterFilesByArticle = [
  ["mixed-poster-01-1.png", "mixed-poster-01-2.png", "mixed-poster-01-3.png"],
  ["mixed-poster-02-1.png", "mixed-poster-02-2.png", "mixed-poster-02-3.png"],
  ["mixed-poster-03-1.png", "mixed-poster-03-2.png", "mixed-poster-03-3.png"],
  ["mixed-poster-04-1.svg", "mixed-poster-04-2.svg", "mixed-poster-04-3.svg"],
  ["mixed-poster-05-1.png", "mixed-poster-05-2.png", "mixed-poster-05-3.png"],
] as const;

const mixedFeed = [
  ['Movies "Christmas Adventures"', "A look at memorable holiday films and the stories behind them.", "Sulyma Bohdan", "2025-12-28T12:00:00Z"],
  ["Best Films 2025", "A year-end selection of films that stayed with us.", "Anna Petrova", "2025-12-23T12:00:00Z"],
  ["Remembering Robert Reiner", "Remembering the filmmaker and performances that shaped generations.", "Rewind Crew", "2025-12-18T12:00:00Z"],
  ["2025 Year in Review FAQ", "Answers to questions about the films and trends of 2025.", "Alex Goncharenko", "2025-12-13T12:00:00Z"],
  ["The Rise of Sci‑Fi in 2025", "A closer look at the new wave of science fiction cinema.", "Anna Petrova", "2025-12-08T12:00:00Z"],
] as const;

function journalFixtureUrl(file: string): string {
  return `https://cdn.example.invalid/journal-figma/${file}`;
}

async function routeJournalFixtureAssets(page: Page, files: readonly string[], folder = "journal-figma"): Promise<void> {
  await Promise.all(files.map(file => page.route(journalFixtureUrl(file), route => route.fulfill({
    path: resolve(process.cwd(), "tests/e2e/fixtures", folder, file),
  }))));
}

const otherEditorialFeeds = [
  { name: "platform", category: "Platform", titles: ["Richard Linklater Curates (December 2025)", "Physical Media Isn’t Going Anywhere", "Lost and Found", "Unreleased Gems", "There’s a List for That!"] },
  { name: "awards", category: "Awards", titles: ["Best in Show: Streaming Giants", "Voices of Animation", "Documentary Dreams", "Best in Show: British & American Cinema", "Best in Show: Musical Moments"] },
] as const;

test("journal renders the dark editorial feed with cover art", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeJournalFixtureAssets(page, [...interviewCoverFiles, ...interviewPosterFilesByArticle.flat()], "journal-interview-figma");
  await page.route("**/api/journal/articles?*", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        content: interviewFeed.map(([title, excerpt, authorName, publishedAt], index) => ({
          id: 910001 + index,
          slug: index === 0 ? "design-journal-fixture" : `design-journal-fixture-${index}`,
          language: "en",
          category: "INTERVIEW",
          title,
          excerpt,
          content: excerpt,
          coverUrl: journalFixtureUrl(interviewCoverFiles[index]),
          posterImages: interviewPosterFilesByArticle[index].map(journalFixtureUrl),
          audioUrl: null,
          authorName,
          publishedAt,
        })),
        totalPages: 1,
        totalElements: 5,
      }),
    });
  });
  await page.route("**/api/journal/articles/archive?*", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });

  await page.goto("/en/journal");

  await expect(page.getByRole("heading", { name: "Journal", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Imperial Wasteland", level: 3 })).toBeVisible();
  await expect(page.getByText("Sulyma Bohdan", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Read" }).first()).toHaveAttribute("href", "/en/journal/design-journal-fixture");
  await expect(page.locator('a[href="/en/journal/design-journal-fixture"] img').first()).toHaveAttribute("src", journalFixtureUrl(interviewCoverFiles[0]));
  await expect(page.locator("main")).toHaveCSS("background-color", "rgb(31, 31, 31)");

  const feature = page.locator("article").first();
  const cover = feature.locator('a[href="/en/journal/design-journal-fixture"]').first();
  await expect(cover).toHaveCSS("border-radius", "30px");
  await expect(page.locator("article")).toHaveCount(5);
  expect(await page.locator("article [data-journal-poster-stack]").evaluateAll(stacks => stacks.map(stack => stack.querySelectorAll("img").length))).toEqual([2, 3, 3, 3, 3]);
  await expect(page.locator('article [class*="cover"] img')).toHaveCount(5);
  await expect(page.locator('article [class*="cover"] img, article [data-journal-poster-stack] img')).toHaveCount(19);
  const articles = page.locator("article");
  for (let articleIndex = 0; articleIndex < interviewFeed.length; articleIndex += 1) {
    const article = articles.nth(articleIndex);
    await article.scrollIntoViewIfNeeded();
    const artwork = article.locator('[class*="cover"] img, [data-journal-poster-stack] img');
    for (let imageIndex = 0; imageIndex < await artwork.count(); imageIndex += 1) {
      await expect.poll(() => artwork.nth(imageIndex).evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const intro = await page.locator('[class*="intro"]').boundingBox();
  expect(intro?.x).toBe(0);
  expect(intro?.width).toBe(1440);
  expect(intro?.height).toBe(818);
  const desktopCover = await cover.boundingBox();
  expect(desktopCover?.x).toBeCloseTo(120, 0);
  expect(desktopCover?.y).toBeCloseTo(212, 0);
  expect(desktopCover?.width).toBe(513);
  expect(desktopCover?.height).toBe(612);
  const featureBody = await feature.locator('[class*="cardBody"]').boundingBox();
  expect(featureBody?.x).toBeCloseTo(748, 0);
  expect(featureBody?.width).toBeCloseTo(572, 0);
  expect(await feature.locator("h3").boundingBox()).toMatchObject({ x: 748 });
  const secondCover = await page.locator("article").nth(1).locator('[class*="cover"]').boundingBox();
  expect(secondCover?.x).toBeCloseTo(120, 0);
  expect(secondCover?.y).toBeCloseTo(995, 0);
  expect(secondCover?.width).toBe(444);
  expect(secondCover?.height).toBe(408);
  const thirdCover = await page.locator("article").nth(2).locator('[class*="cover"]').boundingBox();
  expect(thirdCover?.y).toBeGreaterThanOrEqual(1570);
  expect(thirdCover?.y).toBeLessThanOrEqual(1573);
  await expect(page.getByRole("heading", { name: "Archive", level: 2 })).toHaveCount(0);
  const footer = await page.locator("footer").boundingBox();
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log("journal-interview-frame", { footer, pageHeight });
  expect(footer?.y).toBeCloseTo(3296, 0);
  expect(pageHeight).toBeCloseTo(3561, 0);
  await page.screenshot({ path: "../artifacts/visual-audit-20261124/journal/rewind-interview-feed-en-desktop-1440x3561.png", fullPage: true });

  await page.setViewportSize({ width: 393, height: 852 });
  await expect(cover).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("READY Journal podcast feed matches the desktop Figma frame", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeJournalFixtureAssets(page, [...podcastCoverFiles, ...podcastPosterFilesByArticle.flat()]);
  await page.route("**/api/journal/articles?*", route => route.fulfill({ json: {
    content: podcastFeed.map(([title, excerpt, authorName, publishedAt], index) => ({
      id: 920001 + index, slug: `podcast-figma-${index + 1}`, language: "en", category: "PODCAST",
      title, excerpt, content: excerpt,
      coverUrl: journalFixtureUrl(podcastCoverFiles[index === 2 ? 2 : index < 2 ? index : index + 2]),
      coverImages: index === 2 ? podcastCoverFiles.slice(2, 5).map(journalFixtureUrl) : [],
      posterImages: podcastPosterFilesByArticle[index].map(journalFixtureUrl),
      audioUrl: null, authorName, publishedAt,
    })),
    totalPages: 1, totalElements: podcastFeed.length,
  } }));
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
  await page.goto("/en/journal");
  await expect(page.getByRole("heading", { name: "International Feature Spotlight with Juliette Binoche", level: 3 })).toBeVisible();
  await expect(page.locator("article")).toHaveCount(5);
  const podcastPosterCounts = await page.locator("article [data-journal-poster-stack]").evaluateAll(stacks =>
    stacks.map(stack => stack.querySelectorAll("img").length),
  );
  expect(podcastPosterCounts).toEqual([2, 3, 3, 3, 3]);
  const podcastCoverSources = await page.locator("article").evaluateAll(articles =>
    articles.map(article => article.querySelector('[class*="cover"] img')?.getAttribute("src")),
  );
  expect(new Set(podcastCoverSources).size).toBe(5);
  const podcastCoverImages = page.locator('article [class*="cover"] img');
  await expect(podcastCoverImages).toHaveCount(7);
  const podcastArtworkImages = page.locator('article [class*="cover"] img, article [data-journal-poster-stack] img');
  await expect(podcastArtworkImages).toHaveCount(21);
  for (const image of await podcastArtworkImages.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const leadCover = await page.locator("article").first().locator('[class*="cover"]').boundingBox();
  const nextCover = await page.locator("article").nth(1).locator('[class*="cover"]').boundingBox();
  const footer = await page.locator("footer").boundingBox();
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(leadCover).toMatchObject({ x: 120, y: 212, width: 513, height: 612 });
  expect(nextCover?.y).toBeCloseTo(995, 0);
  expect(Math.abs((footer?.y ?? -1) - 3300)).toBeLessThanOrEqual(4);
  expect(Math.abs(pageHeight - 3565)).toBeLessThanOrEqual(4);
  await expect(page.getByRole("heading", { name: "Archive", level: 2 })).toHaveCount(0);
  await page.screenshot({ path: "../artifacts/visual-audit-20261124/journal/rewind-podcast-feed-en-desktop-1440x3561.png", fullPage: true });
});

test("READY Journal community feed matches its desktop Figma frame", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeJournalFixtureAssets(page, [...communityCoverFiles, ...communityPosterFilesByArticle.flat()]);
  await page.route("**/api/journal/articles?*", route => route.fulfill({ json: {
    content: communityFeed.map(([title, excerpt, authorName, publishedAt], index) => ({
      id: 930001 + index, slug: `community-figma-${index + 1}`, language: "en", category: "COMMUNITY",
      title, excerpt, content: excerpt,
      coverUrl: journalFixtureUrl(communityCoverFiles[index]),
      posterImages: communityPosterFilesByArticle[index].map(journalFixtureUrl),
      audioUrl: null, authorName, publishedAt,
    })),
    totalPages: 1, totalElements: communityFeed.length,
  } }));
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
  await page.goto("/en/journal");
  await expect(page.getByRole("heading", { name: "First Time’s the Charm", level: 3 })).toBeVisible();
  await expect(page.locator("article").first()).toContainText("Community");
  await expect(page.locator("article").first().locator("time")).toHaveAttribute("datetime", "2025-12-20T12:00:00Z");
  await expect(page.getByRole("heading", { name: "Divine Diane", level: 3 })).toBeVisible();
  await expect(page.locator("article")).toHaveCount(5);
  const communityPosterCounts = await page.locator("article [data-journal-poster-stack]").evaluateAll(stacks =>
    stacks.map(stack => stack.querySelectorAll("img").length),
  );
  expect(communityPosterCounts).toEqual([2, 3, 3, 3, 3]);
  const communityCoverSources = await page.locator("article").evaluateAll(articles =>
    articles.map(article => article.querySelector('[class*="cover"] img')?.getAttribute("src")),
  );
  expect(new Set(communityCoverSources).size).toBe(5);
  const communityCoverImages = page.locator('article [class*="cover"] img');
  await expect(communityCoverImages).toHaveCount(5);
  const communityArtworkImages = page.locator('article [class*="cover"] img, article [data-journal-poster-stack] img');
  await expect(communityArtworkImages).toHaveCount(19);
  for (const image of await communityArtworkImages.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const leadCover = await page.locator("article").first().locator('[class*="cover"]').boundingBox();
  const nextCover = await page.locator("article").nth(1).locator('[class*="cover"]').boundingBox();
  const footer = await page.locator("footer").boundingBox();
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(leadCover).toMatchObject({ x: 120, y: 212, width: 513, height: 612 });
  expect(nextCover).toMatchObject({ x: 120, y: 995, width: 444, height: 408 });
  expect(footer?.y).toBeCloseTo(3296, 0);
  expect(pageHeight).toBeCloseTo(3561, 0);
  await expect(page.getByRole("heading", { name: "Archive", level: 2 })).toHaveCount(0);
  await page.screenshot({ path: "../artifacts/visual-audit-20261124/journal/rewind-community-feed-en-desktop-1440x3561.png", fullPage: true });
});

for (const feed of otherEditorialFeeds) {
  test(`READY Journal ${feed.name} feed matches its desktop Figma frame`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.route("**/api/journal/articles?*", route => route.fulfill({ json: {
      content: feed.titles.map((title, index) => ({
        id: 940000 + index, slug: `${feed.name}-figma-${index + 1}`, language: "en", category: feed.category,
        title, excerpt: `Editorial preview for ${title}.`, content: `Editorial content for ${title}.`,
        coverUrl: null, audioUrl: null, authorName: ["Sulyma Bohdan", "Anna Petrova", "Rewind Crew", "Alex Goncharenko", "Anna Petrova"][index],
        publishedAt: `2025-12-${String(28 - index * 5).padStart(2, "0")}T12:00:00Z`,
      })),
      totalPages: 1, totalElements: feed.titles.length,
    } }));
    await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
    await page.goto("/en/journal");
    await expect(page.getByRole("heading", { name: feed.titles[0], level: 3 })).toBeVisible();
    await expect(page.getByRole("heading", { name: feed.titles[4], level: 3 })).toBeVisible();
    await expect(page.locator("article")).toHaveCount(5);
    const leadCover = await page.locator("article").first().locator('[class*="cover"]').boundingBox();
    const nextCover = await page.locator("article").nth(1).locator('[class*="cover"]').boundingBox();
    const footer = await page.locator("footer").boundingBox();
    const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(leadCover).toMatchObject({ x: 120, y: 212, width: 513, height: 612 });
    expect(nextCover).toMatchObject({ x: 120, y: 995, width: 444, height: 408 });
    expect(Math.abs((footer?.y ?? -1) - 3300)).toBeLessThanOrEqual(4);
    expect(Math.abs(pageHeight - 3565)).toBeLessThanOrEqual(4);
    await expect(page.getByRole("heading", { name: "Archive", level: 2 })).toHaveCount(0);
    await page.screenshot({ path: `../artifacts/visual-audit-20261124/journal/rewind-${feed.name}-feed-en-desktop-1440x3561.png`, fullPage: true });
  });
}

test("READY Journal mixed feed uses its exact Figma covers and poster stacks", async ({ page }) => {
  const fixtureFiles = [...mixedCoverFilesByArticle.flat(), ...mixedPosterFilesByArticle.flat()];
  await page.setViewportSize({ width: 1440, height: 900 });
  await routeJournalFixtureAssets(page, fixtureFiles, "journal-mixed-figma");
  await page.route("**/api/journal/articles?*", route => route.fulfill({ json: {
    content: mixedFeed.map(([title, excerpt, authorName, publishedAt], index) => {
      const covers = mixedCoverFilesByArticle[index].map(journalFixtureUrl);
      return {
        id: 945000 + index, slug: `mixed-figma-${index + 1}`, language: "en", category: "CINEMASCOPE",
        title, excerpt, content: excerpt,
        coverUrl: covers[0], coverImages: covers.length > 1 ? covers : [],
        posterImages: mixedPosterFilesByArticle[index].map(journalFixtureUrl),
        audioUrl: null, authorName, publishedAt,
      };
    }),
    totalPages: 1, totalElements: mixedFeed.length,
  } }));
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
  await page.goto("/en/journal");

  const articles = page.locator("article");
  await expect(articles).toHaveCount(5);
  for (let index = 0; index < mixedFeed.length; index += 1) {
    await expect(articles.nth(index).locator("h3")).toHaveText(mixedFeed[index][0]);
  }
  await expect(articles.first().locator('[class*="cover"] [data-journal-cover="3"]')).toBeVisible();
  await expect(articles.nth(4).locator('[class*="cover"] [data-journal-cover="3"]')).toBeVisible();
  await expect(articles.locator('[class*="cover"] img')).toHaveCount(9);
  await expect(articles.locator("[data-journal-poster-stack] img")).toHaveCount(15);
  const artwork = articles.locator('[class*="cover"] img, [data-journal-poster-stack] img');
  await expect(artwork).toHaveCount(24);
  for (let articleIndex = 0; articleIndex < mixedFeed.length; articleIndex += 1) {
    const article = articles.nth(articleIndex);
    await article.scrollIntoViewIfNeeded();
    const images = article.locator('[class*="cover"] img, [data-journal-poster-stack] img');
    for (let imageIndex = 0; imageIndex < await images.count(); imageIndex += 1) {
      await expect.poll(() => images.nth(imageIndex).evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const leadCover = await articles.first().locator('[class*="cover"]').boundingBox();
  const secondCover = await articles.nth(1).locator('[class*="cover"]').boundingBox();
  const footer = await page.locator("footer").boundingBox();
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(leadCover).toMatchObject({ x: 120, y: 212, width: 514, height: 293 });
  expect(secondCover).toMatchObject({ x: 120, y: 995, width: 444, height: 408 });
  expect(Math.abs((footer?.y ?? -1) - 3295)).toBeLessThanOrEqual(4);
  expect(Math.abs(pageHeight - 3560)).toBeLessThanOrEqual(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await expect(page.getByRole("heading", { name: "Archive", level: 2 })).toHaveCount(0);
  await page.screenshot({ path: "../artifacts/visual-audit-20261201/journal/rewind-mixed-feed-en-desktop-1440x3560.png", fullPage: true });
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(articles.first().locator('[class*="cover"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

async function installChristmasArticleFixture(page: Page) {
  const articleAsset = (file: string) => `https://journal-article-fixture.invalid/${file}`;
  await page.route("https://journal-article-fixture.invalid/**", async route => {
    const filename = new URL(route.request().url()).pathname.slice(1);
    const body = await readFile(resolve(process.cwd(), "tests/e2e/fixtures/journal-article-christmas-figma", filename));
    return route.fulfill({ contentType: "image/png", body });
  });
  await page.route("**/api/journal/articles/editorial-frame-fixture**", route => route.fulfill({ json: {
    id: 910002,
    slug: "editorial-frame-fixture",
    language: "en",
    category: "Cinemascope",
    title: "Movies \"Christmas Adventures\"",
    excerpt: "When Christmas Adventure arrives in theaters, legendary Macaulay Culkin recalls how he turned his own nostalgia into a holiday tale, while Mark Wahlberg and Will Ferrell share how their improvisational humor and playful rivalry transformed the story into a comedic spectacle.",
    creditLine: "Directed by Bohdan Sulyma",
    content: "The complete editorial text.",
    coverUrl: articleAsset("christmas-cover-left.png"),
    coverImages: ["christmas-cover-left.png", "christmas-cover-center.png", "christmas-cover-right.png"].map(articleAsset),
    audioUrl: null,
    authorName: "Sulyma Bohdan",
    publishedAt: "2025-12-22T12:00:00Z",
    contentBlocks: [
      { type: "heading", level: 2, text: "Christmas Adventure: Laughter, Nostalgia, and the Magic of Winter Nights" },
      { type: "paragraph", text: "When Christmas Adventure arrives in theaters, legendary Macaulay Culkin recalls how he turned his own nostalgia into a holiday tale, while Mark Wahlberg and Will Ferrell share how their improvisational humor and playful rivalry transformed the story into a comedic spectacle. Together they reflect on why laughter and surprise are just as essential to Christmas cinema as the warmth of family traditions and the magic of winter nights." },
      { type: "heading", level: 2, text: "Introduction: Christmas Cinema as a Cultural Phenomenon" },
      { type: "paragraph", text: "Christmas films have long been an inseparable part of global culture. They not only create a festive atmosphere but also allow audiences to relive childhood memories, feel the warmth of family gatherings, and believe in miracles. Humor, sentimentality, and magic coexist in this genre." },
      { type: "paragraph", text: "Christmas Adventure continues this tradition, blending nostalgia, comedy, and genuine emotion. To understand its place in history, we must revisit the classics — Home Alone, Elf, and Daddy’s Home 2." },
      { type: "heading", level: 2, text: "Home Alone: Nostalgia and the Archetype of Childhood Wonder" },
      { type: "image", url: articleAsset("home-alone-aside.png"), alt: "A scene from Home Alone", caption: null, layout: "aside" },
      { type: "paragraph", text: "Chris Columbus’s Home Alone (1990) became a symbol of the Christmas era. Macaulay Culkin as Kevin McCallister gave audiences the image of a child who faces chaos but finds strength and wit." },
      { type: "paragraph", text: "This film is not just a comedy about burglars and traps. It is about a child learning to cope with loneliness and a family learning to value each other. That is why Home Alone remains a must-watch every holiday season." },
      { type: "paragraph", text: "In Christmas Adventure, Culkin returns to his roots, now as a narrator who shares memories and connects generations of viewers." },
      { type: "heading", level: 2, text: "Elf (2003): The Magic of Naivety and the Power of Laughter" },
      { type: "image", url: articleAsset("elf-aside.png"), alt: "A scene from Elf", caption: null, layout: "aside" },
      { type: "paragraph", text: "Jon Favreau’s Elf starring Will Ferrell is a hymn to childlike innocence and joy. Ferrell’s character Buddy grows up among elves and enters the human world, where his sincerity clashes with cynicism." },
      { type: "paragraph", text: "Elf shows that Christmas magic lives in simple things: the ability to rejoice, the belief in kindness, and the power of laughter. Ferrell in Christmas Adventure continues this line — his comedic energy turns every scene into a celebration." },
      { type: "heading", level: 2, text: "Daddy’s Home 2: Family Conflicts and Humor" },
      { type: "image", url: articleAsset("daddys-home-2-aside.png"), alt: "A scene from Daddy’s Home 2", caption: null, layout: "aside" },
      { type: "paragraph", text: "Sean Anders’s Daddy’s Home 2 (2017), starring Mark Wahlberg and Will Ferrell, is about how different parenting styles collide in one family. Add Christmas, grandparents, and holiday chaos — and you get an explosive mix of humor and warmth." },
      { type: "paragraph", text: "This film shows that the holiday is not only joy but also a test for family relationships. Wahlberg in Christmas Adventure brings the same energy: his charisma and seriousness contrast with Ferrell’s comedic style, creating the perfect duet." },
      { type: "heading", level: 2, text: "Christmas Adventure: A Synthesis of Traditions" },
      { type: "paragraph", text: "The new film unites three threads:" },
      { type: "list", items: [
        "The nostalgia of Home Alone — Culkin as a symbol of childhood and family values.",
        "The comedic magic of Elf — Ferrell as the embodiment of joy and absurdity.",
        "The family conflicts of Daddy’s Home 2 — Wahlberg as the voice of seriousness and structure.",
      ] },
      { type: "paragraph", text: "Together they create a story where laughter and tears intertwine, giving the audience not only entertainment but also a reason to reflect on what makes Christmas special." },
    ],
  } }));
}

test("journal article keeps its cover and content in the editorial frame", async ({ page }) => {
  await installChristmasArticleFixture(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/journal/editorial-frame-fixture");

  await expect(page.getByRole("heading", { level: 1, name: 'Movies "Christmas Adventures"' })).toBeVisible();
  await expect(page.getByText("Sulyma Bohdan", { exact: true })).toBeVisible();
  const creditLine = page.getByText("Directed by Bohdan Sulyma", { exact: true });
  await expect(creditLine).toBeVisible();
  await expect(creditLine).toHaveCSS("font-size", "22px");
  await expect(creditLine).toHaveCSS("font-weight", "700");
  await expect(creditLine).toHaveCSS("text-align", "right");
  await expect(page.locator('[class*="articleContent"] [class*="body"] p').first()).toHaveCSS("font-weight", "400");
  const metadata = page.locator('[class*="eyebrow"]');
  await expect(metadata).toContainText("Cinemascope");
  await expect(metadata.locator("time")).toHaveText("Dec 22, 2025");
  await expect(page.locator('[class*="meta"] time')).toHaveCount(0);
  expect(await metadata.evaluate(element => Boolean(element.compareDocumentPosition(document.querySelector("h1")!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  const frame = page.locator('[class*="articleHeader"]');
  const frameBox = await frame.boundingBox();
  expect(frameBox?.x).toBeCloseTo(120, 0);
  expect(frameBox?.y).toBe(0);
  expect(frameBox?.width).toBe(1200);
  const breadcrumb = frame.getByRole("link", { name: "Journal", exact: true });
  await expect(breadcrumb).toHaveAttribute("href", "/en/journal");
  const pill = await breadcrumb.locator("span").boundingBox();
  const header = await page.getByRole("banner").boundingBox();
  expect(pill!.y).toBeGreaterThanOrEqual(header!.height);
  await expect(breadcrumb.locator("img")).toHaveJSProperty("naturalWidth", 11);
  await expect(breadcrumb.locator("img")).toHaveJSProperty("complete", true);
  await expect(frame.locator('[class*="byline"]')).toHaveCSS("font-size", "20px");
  await expect(frame.locator('[class*="byline"]')).toHaveCSS("text-transform", "uppercase");
  const divider = frame.locator('img[src$="article-divider.svg"]');
  await expect(divider).toHaveJSProperty("complete", true);
  expect((await divider.boundingBox())?.width).toBe(1200);
  expect(frameBox!.height).toBeGreaterThanOrEqual(909);

  const hero = page.locator('[class*="coverHero"]');
  await expect(hero).toHaveCSS("border-radius", "30px");
  await expect(hero.locator("img")).toHaveCount(3);
  expect(await hero.locator("img").evaluateAll(images => images.map(image => new URL((image as HTMLImageElement).src).pathname.split("/").at(-1)))).toEqual([
    "christmas-cover-left.png", "christmas-cover-center.png", "christmas-cover-right.png",
  ]);
  await expect.poll(() => hero.locator("img").evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  const heroBox = await hero.boundingBox();
  expect(heroBox?.x).toBeCloseTo(120, 0);
  expect(heroBox!.y).toBeCloseTo(433, 0);
  expect(heroBox?.width).toBe(1126);
  expect(heroBox?.height).toBe(642);
  expect(heroBox?.y).toBeGreaterThan(400);

  const content = await page.locator('[class*="articleContent"]').boundingBox();
  expect(content!.y).toBeGreaterThanOrEqual(heroBox!.y + heroBox!.height - 1);
  const articleImages = page.locator('[class*="articleContent"] figure[class*="figure"] img');
  await expect(articleImages).toHaveCount(3);
  expect(await articleImages.first().evaluate(image => image.closest("figure")?.previousElementSibling?.textContent?.trim())).toBe("Home Alone: Nostalgia and the Archetype of Childhood Wonder");
  expect(await articleImages.nth(1).evaluate(image => image.closest("figure")?.previousElementSibling?.textContent?.trim())).toBe("Elf (2003): The Magic of Naivety and the Power of Laughter");
  expect(await articleImages.nth(2).evaluate(image => image.closest("figure")?.previousElementSibling?.textContent?.trim())).toBe("Daddy’s Home 2: Family Conflicts and Humor");
  expect(await articleImages.evaluateAll(images => images.map(image => new URL((image as HTMLImageElement).src).pathname.split("/").at(-1)))).toEqual([
    "home-alone-aside.png", "elf-aside.png", "daddys-home-2-aside.png",
  ]);
  for (const image of await articleImages.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0)).toBe(true);
  }
  await expect(page.locator('[class*="articleContent"] h2')).toHaveCount(6);
  await expect(page.locator('[class*="articleContent"] ul li')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.evaluate(async () => { await document.fonts.ready; });
  const articleGeometry = await page.evaluate(() => {
    const box = (element: Element | null) => {
      if (!element) return null;
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y: y + window.scrollY, width, height };
    };
    return {
      header: box(document.querySelector('[class*="articleHeader"]')),
      title: box(document.querySelector("h1")),
      byline: box(document.querySelector('[class*="byline"]')),
      hero: box(document.querySelector('[class*="coverHero"]')),
      excerpt: box(document.querySelector('[class*="excerpt"]')),
      creditLine: box(document.querySelector('[class*="creditLine"]')),
      body: box(document.querySelector('[class*="articleContent"] [class*="body"]')),
      headings: Array.from(document.querySelectorAll('[class*="articleContent"] h2')).map(element => box(element)),
      asideImages: Array.from(document.querySelectorAll('[class*="articleContent"] figure[class*="aside"]')).map(element => box(element)),
      footer: box(document.querySelector("footer")),
      height: document.documentElement.scrollHeight,
    };
  });
  console.log("JOURNAL_CHRISTMAS_ARTICLE_FIGMA_GEOMETRY", JSON.stringify(articleGeometry));
  expect(Math.abs(articleGeometry.headings[2]!.y - 1785)).toBeLessThanOrEqual(10);
  expect(Math.abs(articleGeometry.asideImages[0]!.y - 1828)).toBeLessThanOrEqual(10);
  expect(Math.abs(articleGeometry.footer!.y - 2855)).toBeLessThanOrEqual(10);
  const captureDirectory = resolve(process.cwd(), "../artifacts/visual-audit-20261201/journal");
  mkdirSync(captureDirectory, { recursive: true });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: resolve(captureDirectory, "rewind-christmas-article-en-desktop-1440.png"), fullPage: true });
});

test("the mobile Journal article aligns its author, cover and excerpt with Figma", async ({ page }) => {
  await installChristmasArticleFixture(page);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("en/journal/editorial-frame-fixture");
  await expect(page.getByText("Sulyma Bohdan", { exact: true })).toBeVisible();
  const phoneLead = await page.evaluate(() => {
    const cover = document.querySelector<HTMLElement>('[class*="coverHero"]')!;
    const byline = document.querySelector<HTMLElement>('[class*="byline"]')!;
    const excerpt = document.querySelector<HTMLElement>('[class*="excerpt"]')!;
    const { x, y, width, height } = cover.getBoundingClientRect();
    return {
      x, coverTop: y + window.scrollY, width, height,
      authorTop: byline.getBoundingClientRect().top + window.scrollY,
      excerptTop: excerpt.getBoundingClientRect().top + window.scrollY,
      authorColor: getComputedStyle(byline).color,
      coverRadius: getComputedStyle(cover).borderRadius,
    };
  });
  expect(phoneLead).toMatchObject({ x: 16, width: 361, authorColor: "rgb(184, 184, 184)", coverRadius: "24px" });
  expect(Math.abs(phoneLead.authorTop - 274)).toBeLessThanOrEqual(8);
  expect(Math.abs(phoneLead.coverTop - 320)).toBeLessThanOrEqual(8);
  expect(Math.abs(phoneLead.height - 249)).toBeLessThanOrEqual(1);
  expect(Math.abs(phoneLead.excerptTop - 621)).toBeLessThanOrEqual(8);
  const coverImages = page.locator('[class*="coverHero"] img');
  await expect(coverImages).toHaveCount(3);
  await expect.poll(() => coverImages.evaluateAll(images => images.every(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await expect(page.locator('[class*="articleContent"] figure[class*="figure"] img')).toHaveCount(3);
  for (const width of [393, 320]) {
    await page.setViewportSize({ width, height: 852 });
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  }
});

test("Awards journal feed renders the five Figma source covers", async ({ page }) => {
  const titles = [
    "Best in Show: Streaming Giants",
    "Voices of Animation",
    "Documentary Dreams",
    "Best in Show: British & American Cinema",
    "Best in Show: Musical Moments",
  ];
  const coverNames = titles.map((_, index) => `award-cover-${String(index + 1).padStart(2, "0")}.png`);
  const posterNames = Array.from({ length: 15 }, (_, index) => `award-poster-${String(index + 1).padStart(2, "0")}.png`);
  await page.route("https://journal-awards-fixture.invalid/**", async route => {
    const filename = new URL(route.request().url()).pathname.slice(1);
    if (!/^(award-cover-0[1-5]|award-poster-(0[1-9]|1[0-5]))\.png$/.test(filename)) return route.abort();
    await route.fulfill({
      contentType: "image/png",
      body: await readFile(resolve(process.cwd(), "tests/e2e/fixtures/journal-awards-figma", filename)),
    });
  });
  await page.route("**/api/journal/articles?*", route => route.fulfill({ json: {
    content: titles.map((title, index) => ({
      id: 949000 + index,
      slug: `awards-source-${index + 1}`,
      language: "en",
      category: "AWARDS",
      title,
      excerpt: `Awards fixture ${index + 1}.`,
      content: `Awards fixture ${index + 1}.`,
      coverUrl: `https://journal-awards-fixture.invalid/${coverNames[index]}`,
      coverImages: null,
      posterImages: posterNames.slice(index * 3, index * 3 + 3).map(name => `https://journal-awards-fixture.invalid/${name}`),
      audioUrl: null,
      authorName: "Rewind Crew",
      publishedAt: `2025-12-${String(28 - index * 5).padStart(2, "0")}T12:00:00Z`,
    })),
    totalPages: 1,
    totalElements: 5,
  } }));
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/journal?category=AWARDS");
  await expect(page.locator("article")).toHaveCount(5);
  await expect(page.locator("article h3")).toHaveText(titles);
  const covers = page.locator('article a[class*="cover"] img');
  await expect(covers).toHaveCount(5);
  for (const cover of await covers.all()) {
    await cover.scrollIntoViewIfNeeded();
    await expect.poll(() => cover.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  }
  const loadedNames = await covers.evaluateAll(images => images.map(image => new URL(image.currentSrc).pathname.slice(1)));
  expect(loadedNames).toEqual(coverNames);
  const dimensions = await covers.evaluateAll(images => images.map(image => [image.naturalWidth, image.naturalHeight]));
  expect(dimensions).toEqual([[515, 296], [444, 407], [444, 407], [442, 408], [442, 408]]);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const posterStacks = page.locator("[data-journal-poster-stack]");
  await expect(posterStacks).toHaveCount(5);
  const stackBoxes = await posterStacks.evaluateAll(elements => elements.map(element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  }));
  expect(stackBoxes).toEqual([
    { x: 1008, y: 566, width: 315, height: 260 },
    { x: 1013, y: 1142, width: 310, height: 260 },
    { x: 1013, y: 1718, width: 310, height: 260 },
    { x: 1013, y: 2295, width: 310, height: 260 },
    { x: 1013, y: 2876, width: 310, height: 260 },
  ]);
  for (const [index, stack] of (await posterStacks.all()).entries()) {
    const posters = stack.locator("img");
    await expect(posters).toHaveCount(3);
    await stack.scrollIntoViewIfNeeded();
    await expect.poll(() => posters.evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
    const posterFiles = await posters.evaluateAll(images => images.map(image => new URL(image.currentSrc).pathname.slice(1)));
    expect(posterFiles).toEqual(posterNames.slice(index * 3, index * 3 + 3));
  }
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(posterStacks.first()).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
});

test("empty Journal skips unusable filters and archive and offers a useful next step", async ({ page }) => {
  await page.route("**/api/journal/articles?*", route => route.fulfill({ json: {
    content: [], totalPages: 0, totalElements: 0, number: 0, size: 20,
  } }));
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));

  for (const [locale, width, expectedTitle, expectedEmpty, expectedAction] of [
    ["uk", 393, "Журнал", "Опублікованих статей поки немає.", "Переглянути фільми"],
    ["en", 393, "Journal", "No published articles yet.", "Browse films"],
    ["uk", 1440, "Журнал", "Опублікованих статей поки немає.", "Переглянути фільми"],
    ["en", 1440, "Journal", "No published articles yet.", "Browse films"],
  ] as const) {
    await page.setViewportSize({ width, height: width === 393 ? 852 : 900 });
    await page.goto(`/${locale}/journal`);
    const main = page.locator("main:not([class*='routeLoading'])");
    await expect(main).toHaveAttribute("aria-busy", "false");
    await expect(main.getByRole("heading", { level: 1, name: expectedTitle })).toBeVisible();
    await expect(main.getByText(expectedEmpty, { exact: true })).toBeVisible();
    await expect(main.getByRole("link", { name: expectedAction })).toHaveAttribute("href", `/${locale}/films/discover`);
    if (width === 393) {
      const title = main.getByRole("heading", { level: 1, name: expectedTitle });
      const card = main.locator("[class*='emptyState']");
      const action = card.getByRole("link", { name: expectedAction });
      const box = async (locator: typeof title) => locator.boundingBox();
      expect(await box(title)).toMatchObject({ x: 16, y: 84, width: 150, height: 38 });
      expect(await box(card)).toMatchObject({ x: 16, y: 160, width: 361, height: 112 });
      expect(await box(action)).toMatchObject({ x: 34, y: 212, width: 207, height: 44 });
      expect(await page.locator("footer").boundingBox()).toMatchObject({ y: 852 });
      const mobileNavigation = page.locator("header nav[class*='mobileNav']");
      await expect(mobileNavigation).toBeVisible();
      expect(await mobileNavigation.boundingBox()).toMatchObject({ y: 760 });
      await page.screenshot({ path: `../artifacts/visual-audit-20261125/journal/journal-empty-${locale}-393.png` });
    }
    await expect(main.getByRole("combobox")).toHaveCount(0);
    await expect(main.getByRole("heading", { name: /Архів|Archive/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect((await main.boundingBox())?.height).toBeLessThan(width === 393 ? 900 : 600);
  }
  await page.setViewportSize({ width: 320, height: 852 });
  await page.goto("/en/journal");
  await expect(page.getByText("No published articles yet.", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("READY Platform feed renders the exact Figma cover collage and poster stacks", async ({ page }) => {
  test.setTimeout(60_000);
  const titles = [
    "Richard Linklater Curates (December 2025)",
    "Physical Media Isn’t Going Anywhere",
    "Lost and Found",
    "Unreleased Gems",
    "There’s a List for That!",
  ];
  const platformAssets = [...platformCoverFilesByArticle.flat(), ...platformPosterFilesByArticle.flat()];
  await Promise.all(platformAssets.map(file => page.route(journalFixtureUrl(file), route => route.fulfill({
    path: resolve(process.cwd(), "tests/e2e/fixtures/journal-platform-figma", file),
  }))));
  await page.route("**/api/journal/articles?*", route => route.fulfill({ json: {
    content: titles.map((title, index) => ({
      id: 948000 + index, slug: `platform-source-${index + 1}`, language: "en", category: "PLATFORM",
      title, excerpt: `Platform fixture ${index + 1}.`, content: `Platform fixture ${index + 1}.`,
      coverUrl: journalFixtureUrl(platformCoverFilesByArticle[index][0]),
      coverImages: platformCoverFilesByArticle[index].map(journalFixtureUrl),
      posterImages: platformPosterFilesByArticle[index].map(journalFixtureUrl), audioUrl: null,
      authorName: ["Sulyma Bohdan", "Anna Petrova", "Rewind Crew", "Alex Goncharenko", "Anna Petrova"][index],
      publishedAt: `2025-12-${String(17 - index * 2).padStart(2, "0")}T12:00:00Z`,
    })), totalPages: 1, totalElements: titles.length,
  } }));
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/journal");

  const lead = page.locator("article").first();
  await expect(lead.getByRole("heading", { name: titles[0] })).toBeVisible();
  await expect(lead.locator('[class*="cover"] img')).toHaveCount(3);
  await expect(lead.locator('[class*="posterLayer"]')).toHaveCount(3);
  expect(await lead.locator('[class*="cover"]').boundingBox()).toMatchObject({ x: 120, y: 212, width: 514, height: 293 });
  expect(await page.locator('article [class*="cover"] img, article [data-journal-poster-stack] img').count()).toBe(22);
  const articles = page.locator("article");
  for (let articleIndex = 0; articleIndex < titles.length; articleIndex += 1) {
    const article = articles.nth(articleIndex);
    await expect(article.locator('[class*="posterLayer"]')).toHaveCount(3);
    await article.scrollIntoViewIfNeeded();
    const images = article.locator('[class*="cover"] img, [data-journal-poster-stack] img');
    for (let imageIndex = 0; imageIndex < await images.count(); imageIndex += 1) {
      const image = images.nth(imageIndex);
      await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  expect(await page.locator("article").nth(1).locator('[class*="cover"]').boundingBox()).toMatchObject({ x: 120, y: 995, width: 444, height: 408 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
});

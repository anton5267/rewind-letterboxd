import { expect, test, type BrowserContext } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const directedTitles = ["Titanic", "Avatar", "Avatar: The Way of Water", "Avatar: Fire and Ash", "Aliens", "The Terminator", "Terminator 2: Judgment Day", "True Lies", "The Abyss", "Ghosts of the Abyss", "Aliens of the Deep"];
const writtenTitles = ["Titanic", "Avatar", "Avatar: The Way of Water", "Avatar: Fire and Ash", "Aliens", "The Terminator", "Terminator 2: Judgment Day", "True Lies", "Point Break", "Alita: Battle Angel", "Rambo: First Blood Part II", "Strange Days"];
const posterAssets: Record<string, string> = {
  "Titanic": "poster-01-titanic.png",
  "Avatar": "poster-02-avatar.png",
  "Avatar: The Way of Water": "poster-03-avatar-way-of-water.png",
  "Avatar: Fire and Ash": "poster-04-avatar-fire-and-ash.png",
  "Aliens": "poster-05-aliens.png",
  "The Terminator": "poster-06-terminator.png",
  "Terminator 2: Judgment Day": "poster-07-terminator-2.png",
  "True Lies": "poster-08-true-lies.png",
  "The Abyss": "poster-09-the-abyss.png",
  "Ghosts of the Abyss": "poster-10-ghosts-of-the-abyss.png",
  "Aliens of the Deep": "poster-11-aliens-of-the-deep.png",
  "Point Break": "poster-12-point-break.png",
  "Alita: Battle Angel": "poster-13-alita.png",
  "Rambo: First Blood Part II": "poster-14-rambo.png",
  "Strange Days": "poster-15-strange-days.png",
};
const art = (file: string) => `https://images.example.invalid/james-cameron/${file}`;

function credits(titles: string[], startId: number) {
  return titles.map((title, index) => ({
    id: startId + index, title, releaseDate: `${2025 - index}-01-01`, rating: 4.2,
    photoUrl: art(posterAssets[title]), characterName: null,
  }));
}

async function installDirectorFixture(context: BrowserContext) {
  const imageContentTypes = new Map<string, string>();
  await context.route("https://images.example.invalid/**", route => {
    const file = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    imageContentTypes.set(file, "image/png");
    return route.fulfill({
      path: resolve(process.cwd(), `tests/e2e/fixtures/james-cameron-figma/${file}`),
      contentType: "image/png",
    });
  });
  await context.route(url => {
    const pathname = new URL(url).pathname;
    return pathname.startsWith("/api/") || pathname.includes("/functions/v1/rewind-api/api/");
  }, route => {
    const url = new URL(route.request().url());
    const apiPath = url.pathname.slice(url.pathname.lastIndexOf("/api/"));
    if (apiPath === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (apiPath === "/api/genres") return route.fulfill({ json: [] });
    if (apiPath === "/api/directors/85") return route.fulfill({ json: {
      id: 85, name: "James Cameron", photoUrl: art("portrait-james-cameron.png"), type: "DIRECTOR",
      relatedPeople: [{ id: 85, type: "WRITER" }],
      biography: "James Francis Cameron is a Canadian filmmaker. He is a major figure in the post-New Hollywood era and often uses novel technologies with a classical filmmaking style. Cameron first gained",
      biographyLanguage: "en", careerJobs: ["Producer"], films: credits(directedTitles, 990_000),
    } });
    if (apiPath === "/api/writers/85") return route.fulfill({ json: {
      id: 85, name: "James Cameron", photoUrl: art("portrait-james-cameron.png"), type: "WRITER", films: credits(writtenTitles, 991_000),
    } });
    if (apiPath.startsWith("/api/movies/") && apiPath.endsWith("/details")) return route.fulfill({ json: { backdropUrl: null } });
    return route.fulfill({ json: { content: [], totalElements: 0, totalPages: 0, number: 0 } });
  });
  return imageContentTypes;
}

test("READY James Cameron director frame matches desktop Figma composition", async ({ context, page }) => {
  const imageContentTypes = await installDirectorFixture(context);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/uk/people/director/85");
  const directed = page.locator('section[aria-labelledby="filmography-title"]');
  const written = page.locator('section[aria-labelledby="person-writer-85-title"]');
  await expect(page.getByRole("heading", { level: 1, name: "James Cameron" })).toBeVisible();
  await expect(page.getByTestId("person-role-summary")).toHaveText("Сценарист | Продюсер | Режисер");
  const profilePortrait = page.getByRole("img", { name: "James Cameron" });
  await expect(profilePortrait).toHaveJSProperty("complete", true);
  expect(await profilePortrait.evaluate(element => getComputedStyle(element).objectPosition)).toBe("50% 25%");
  await expect(directed.locator("article")).toHaveCount(11);
  await expect(written.locator("article")).toHaveCount(12);
  const expectedArtwork = [...new Set([...directedTitles, ...writtenTitles])].map(title => posterAssets[title]);
  for (const file of ["portrait-james-cameron.png", ...expectedArtwork]) {
    await expect.poll(() => imageContentTypes.get(file)).toBe("image/png");
  }
  await expect(directed.getByRole("heading", { level: 2, name: "Режисерські роботи" })).toBeVisible();
  await expect(written.getByRole("heading", { level: 2, name: "Сценарні роботи" })).toBeVisible();
  const geometry = await page.evaluate(() => {
    const rect = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) return null;
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return {
      pageHeight: document.documentElement.scrollHeight,
      hero: rect("main > section:first-child"),
      directed: rect('section[aria-labelledby="filmography-title"]'),
      directedGrid: rect("#person-films"),
      written: rect('section[aria-labelledby^="person-writer-"]'),
      writtenGrid: rect("#person-writer-85-grid"),
      footer: rect("footer"),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  console.log("JAMES_CAMERON_READY_FIGMA", geometry);
  expect(geometry.overflow).toBe(0);
  expect(Math.abs(geometry.pageHeight - 2842)).toBeLessThanOrEqual(1);
  expect(geometry.hero?.height).toBe(907);
  expect(geometry.directedGrid?.y).toBe(1092);
  expect(Math.abs((geometry.writtenGrid?.y ?? 0) - 1847)).toBeLessThanOrEqual(1);
  expect(Math.abs((geometry.footer?.y ?? 0) - 2577)).toBeLessThanOrEqual(1);
  await mkdir(resolve(process.cwd(), "../artifacts/visual-audit-20261125/people"), { recursive: true });
  await page.screenshot({ path: resolve(process.cwd(), "../artifacts/visual-audit-20261125/people/james-cameron-uk-desktop-1440.png"), fullPage: true });

  await page.setViewportSize({ width: 393, height: 1601 });
  await page.goto("/uk/people/director/85");
  await expect(page.getByRole("heading", { level: 1, name: "James Cameron" })).toBeVisible();
  await expect(directed.locator("article")).toHaveCount(11);
  await expect(written.locator("article")).toHaveCount(12);
  const phoneGeometry = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    portraitPosition: getComputedStyle(document.querySelector<HTMLImageElement>('main img[alt="James Cameron"]')!).objectPosition,
    hero: document.querySelector("main > section:first-child")!.getBoundingClientRect().height,
    directedHeading: document.querySelector('#filmography-title')!.getBoundingClientRect().top,
    directedGrid: document.querySelector('#person-films')!.getBoundingClientRect().top,
    writtenHeading: document.querySelector('#person-writer-85-title')!.getBoundingClientRect().top,
    writtenGrid: document.querySelector('#person-writer-85-grid')!.getBoundingClientRect().top,
  }));
  console.log("JAMES_CAMERON_READY_FIGMA_PHONE", phoneGeometry);
  expect(phoneGeometry.width).toBe(393);
  expect(phoneGeometry.portraitPosition).toBe("50% 25%");
  expect(Math.abs(phoneGeometry.hero - 499)).toBeLessThanOrEqual(1);
  expect(Math.abs(phoneGeometry.directedHeading - 542)).toBeLessThanOrEqual(1);
  expect(Math.abs(phoneGeometry.directedGrid - 582)).toBeLessThanOrEqual(1);
  await expect(page.getByRole("button", { name: "Показати всі фільми" })).toHaveCount(0);
  expect(Math.abs(phoneGeometry.writtenHeading - 1058)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: resolve(process.cwd(), "../artifacts/visual-audit-20261125/people/james-cameron-uk-mobile-393.png"), fullPage: false });
});

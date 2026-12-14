import { expect, test, type Page } from "@playwright/test";

const movieId = 975001;
const title = `A long film title ${"without-a-convenient-word-boundary".repeat(5)}`;
const plot = `${"A supplied plot remains readable in full after its compact hero preview. ".repeat(50)}The final sentence must remain available.`;
const actors = Array.from({ length: 7 }, (_, index) => ({
  id: index + 1, name: `Cast member ${index + 1}`, characterName: `Character ${index + 1}`, photoUrl: null,
}));
const directors = [
  { id: 21, name: "First director", photoUrl: null },
  { id: 22, name: "Second director", photoUrl: null },
];
const producer = { id: 31, name: "Film producer", photoUrl: null };
const writer = { tmdbId: 41, name: "Film writer", photoUrl: null };
const similarMovies = Array.from({ length: 6 }, (_, index) => ({
  id: movieId + index + 1,
  title: `Similar film ${index + 1} ${"with-a-long-title".repeat(5)}`,
  photoUrl: null, releaseDate: "2001-01-01", rating: 4,
}));

async function fixture(page: Page, empty = false) {
  const writes: string[] = [];
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "movie-alignment-csrf" }, headers: { "Set-Cookie": "XSRF-TOKEN=movie-alignment-csrf; Path=/; SameSite=Lax" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (request.method() !== "GET") { writes.push(`${request.method()} ${pathname}`); return route.abort(); }
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === `/api/movies/${movieId}/details`) return route.fulfill({ json: {
      id: movieId, title, shortPlot: empty ? null : plot, photoUrl: null, backdropUrl: null,
      releaseDate: "2001-01-01", durationMinutes: 120, ageRating: "12+", rating: 4,
      trailerUrl: null, genres: [], actors: empty ? [] : actors, directors: empty ? [] : directors,
      producers: empty ? [] : [producer], writers: empty ? [] : [writer], externalRatings: [],
      similarMovies: empty ? [] : similarMovies, myFlags: null,
    } });
    if (pathname === `/api/movies/${movieId}/reviews`) return route.fulfill({ json: { content: [], number: 0, size: 10, totalElements: 0, totalPages: 0, first: true, last: true } });
    return route.fulfill({ status: 404, json: {} });
  });
  return { writes, pageErrors };
}

async function ready(page: Page, lang: "uk" | "en") {
  await page.goto(`/${lang}/films/${movieId}`);
  await expect(page.locator("#movie-title")).toHaveText(title);
  await expect(page.locator('main[aria-busy="true"], main [aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

async function noPageOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

for (const { width, lang } of [{ width: 320, lang: "en" }, { width: 393, lang: "uk" }] as const) {
  test(`mobile movie ${width}px keeps the full plot, reading order, and focused cast and recommendation cards visible`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const state = await fixture(page);
    await ready(page, lang);
    const hero = page.locator('section[aria-labelledby="movie-title"]');
    expect((await hero.boundingBox())!.y).toBe(0);
    const posterBox = await hero.locator('[class*="posterFrame"]').boundingBox();
    expect(posterBox!.width).toBe(120);
    expect(posterBox!.x + posterBox!.width / 2).toBeCloseTo(width / 2, 0);
    const titleBox = await page.locator("#movie-title").boundingBox();
    expect(titleBox!.y).toBeLessThan(posterBox!.y);
    await expect(page.locator("#movie-title")).toHaveCSS("font-size", "26px");
    const synopsis = await hero.locator('p[class*="plot"]').boundingBox();
    expect(posterBox!.y - (synopsis!.y + synopsis!.height)).toBeCloseTo(24, 0);
    const backBox = await hero.getByRole("link", { name: lang === "uk" ? "Фільми" : "Films", exact: true }).boundingBox();
    expect(backBox!.y).toBeGreaterThanOrEqual(0);
    expect(backBox!.y).toBeLessThan(100);
    expect(backBox!.width).toBeGreaterThanOrEqual(44);
    expect(backBox!.height).toBeGreaterThanOrEqual(44);
    const preview = hero.getByText(plot, { exact: true });
    const storyline = page.locator('section[aria-labelledby="storyline-title"]');
    const fullPlot = storyline.getByText(plot, { exact: true });
    await expect(storyline).toBeVisible();
    await expect(fullPlot).toHaveText(plot);
    const previewGeometry = await preview.evaluate(element => ({
      fontSize: getComputedStyle(element).fontSize,
      lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
      clamp: getComputedStyle(element).webkitLineClamp,
      height: element.getBoundingClientRect().height,
      fullHeight: element.scrollHeight,
    }));
    expect(previewGeometry.fontSize).toBe("14px");
    expect(previewGeometry.clamp === "none" || previewGeometry.clamp === "").toBe(true);
    expect(previewGeometry.fullHeight - previewGeometry.height).toBeLessThanOrEqual(1);
    expect(await fullPlot.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
    const order = await page.locator('main section[aria-labelledby]').evaluateAll(elements => elements.map(element => element.getAttribute("aria-labelledby")));
    expect(order.slice(order.indexOf("reviews-title"), order.indexOf("reviews-title") + 3)).toEqual(["reviews-title", "similar-title", "storyline-title"]);

    const crew = page.locator('section[aria-labelledby="mobile-crew-title"]');
    await expect(crew.getByRole("link", { name: /Film producer/ })).toHaveAttribute("href", `/${lang}/people/producer/${producer.id}`);
    await expect(crew.getByRole("link", { name: /Film writer/ })).toHaveAttribute("href", `/${lang}/people/writer/${writer.tmdbId}`);

    for (const [sectionTitle, count] of [["mobile-crew-title", directors.length + actors.length + 2], ["similar-title", similarMovies.length]] as const) {
      const links = page.locator(`section[aria-labelledby="${sectionTitle}"]`).getByRole("link");
      await expect(links).toHaveCount(count);
      const rail = links.first().locator("..");
      expect(await rail.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
      await links.first().focus();

      const forward = Array.from({ length: count }, (_, index) => index);
      const backward = forward.slice(0, -1).reverse();
      for (const [step, index] of [...forward, ...backward].entries()) {
        const link = links.nth(index);
        if (step > 0) await page.keyboard.press(step < count ? "Tab" : "Shift+Tab");
        await expect(link).toBeFocused();
        await expect.poll(() => link.evaluate(element => {
          const item = element.getBoundingClientRect();
          const viewport = element.parentElement!.getBoundingClientRect();
          return Math.max(viewport.left - item.left, item.right - viewport.right);
        }), { message: `${sectionTitle}, card ${index + 1} is clipped while focused` }).toBeLessThanOrEqual(1);
      }
      expect(await links.first().evaluate(element => getComputedStyle(element).outlineStyle)).toBe("solid");
    }
    await noPageOverflow(page);
    expect(state.writes).toEqual([]);
    expect(state.pageErrors).toEqual([]);
  });
}

for (const { width, back } of [
  { width: 393, back: "page link" },
  { width: 393, back: "browser history" },
  { width: 1440, back: "page link" },
] as const) {
  test(`returning from a filmography restores the cast link at ${width}px via ${back}`, async ({ page }) => {
    const actor = actors[3];
    await fixture(page);
    await page.route(`**/api/actors/${actor.id}?**`, route => route.fulfill({ json: {
      ...actor, type: "ACTOR", films: [],
    } }));
    await page.route("**/api/genres", route => route.fulfill({ json: [] }));
    await page.setViewportSize({ width, height: 750 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const source = `/en/films/${movieId}?reviewView=all#similar-title`;
    await page.goto(source);
    const credit = page.getByRole("link", { name: new RegExp(`^${actor.name}`) });
    await credit.press("Enter");
    await expect(page.getByRole("heading", { name: actor.name, exact: true })).toBeVisible();
    if (back === "browser history") await page.goBack();
    else await page.getByRole("main").getByRole("link", { name: width < 768 ? "Back" : "Back to film", exact: true }).click();
    await expect(page).toHaveURL(source);
    await expect(credit).toBeFocused();
    await expect(credit).toBeInViewport({ ratio: 1 });
  });
}

test("desktop movie retains its full hero plot and six-column recommendation layout", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await fixture(page);
  await ready(page, "en");
  const hero = page.locator('section[aria-labelledby="movie-title"]');
  await expect(hero).toHaveCSS("min-height", "1118px");
  await expect(hero).toHaveCSS("border-radius", "0px");
  const poster = await hero.locator('[class*="posterFrame"]').boundingBox();
  expect(poster?.width).toBeCloseTo(275, 0);
  await expect(page.locator("#mobile-rating-title")).toBeVisible();
  const preview = hero.getByText(plot, { exact: true });
  expect(await preview.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
  await expect(page.locator('section[aria-labelledby="storyline-title"]').getByText(plot, { exact: true })).toBeVisible();
  const links = page.locator('section[aria-labelledby="similar-title"]').getByRole("link");
  const boxes = await links.evaluateAll(elements => elements.map(element => ({ x: element.getBoundingClientRect().x, y: element.getBoundingClientRect().y })));
  expect(boxes).toHaveLength(6);
  expect(new Set(boxes.map(box => box.y)).size).toBe(1);
  expect(boxes.every((box, index) => index === 0 || box.x > boxes[index - 1].x)).toBe(true);
  await noPageOverflow(page);
  expect(state.writes).toEqual([]);
  expect(state.pageErrors).toEqual([]);
});

test("missing API plot does not create a storyline or invented recommendation content", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 700 });
  const state = await fixture(page, true);
  await ready(page, "en");
  await expect(page.locator('section[aria-labelledby="storyline-title"]').getByText("A storyline is not available yet.", { exact: true })).toBeVisible();
  const similar = page.locator('section[aria-labelledby="similar-title"]');
  await expect(similar.getByRole("link")).toHaveCount(1);
  await expect(similar.getByRole("link", { name: "Explore TMDB films", exact: true })).toHaveAttribute("href", "/en/films#tmdb-discovery-panel");
  await expect(similar.getByText("No similar films found yet.", { exact: true })).toBeVisible();
  await noPageOverflow(page);
  expect(state.writes).toEqual([]);
  expect(state.pageErrors).toEqual([]);
});

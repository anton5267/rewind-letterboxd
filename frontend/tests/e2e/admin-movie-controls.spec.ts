import { expect, test, type Locator, type Page } from "@playwright/test";
import { adminMovieFixture } from "./fixtures/admin-movie";

async function expectStacked(page: Page, width: number, blocks: Locator[]) {
  // Resizing can scroll the focused field between separate boundingBox calls.
  // Read every edge in one layout snapshot, including the first catalog row.
  const handles = await Promise.all(blocks.map(block => block.elementHandle()));
  const boxes = await page.evaluate(elements => elements.map(element => {
    const { top, bottom, height } = element.getBoundingClientRect();
    return { top, bottom, height };
  }), handles);
  for (const [index, box] of boxes.entries()) {
    expect(box.height, `Block ${index} must be visible at ${width}px`).toBeGreaterThan(0);
    if (index > 0) {
      expect(box.top - boxes[index - 1].bottom, `Gap before block ${index} at ${width}px`).toBeGreaterThan(0);
    }
  }
}

for (const published of [true, false]) {
  test(`Ukrainian film card fits narrow screens (published=${published})`, async ({ page }) => {
    const { movies, movie, writes } = await adminMovieFixture(page, { lang: "uk", published });
    const card = movies.getByRole("listitem").filter({ hasText: movie.title });
    const status = card.getByText("Статус", { exact: true });
    const edit = card.locator("[data-admin-movie-edit-id]");
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 393, 480, 481, 560, 768, 900, 1024, 1101, 1200, 1536]) {
      await page.setViewportSize({ width, height: 820 });
      expect(await status.evaluate(label => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length;
      }), String(width)).toBe(1);
      expect(await edit.evaluate(button => button.scrollWidth - button.clientWidth), String(width)).toBeLessThanOrEqual(1);
      expect(await card.evaluate(row => row.scrollWidth - row.clientWidth), String(width)).toBeLessThanOrEqual(1);
      await card.locator("summary").click();
      const change = card.locator("[data-admin-movie-publication-id]");
      await expect(change).toBeVisible();
      if (width <= 560 || (width >= 768 && width <= 1100)) {
        expect(await card.evaluate(row => {
          const panel = row.querySelector("details[open] > div")!.getBoundingClientRect();
          const bounds = row.getBoundingClientRect();
          const editBounds = row.querySelector("[data-admin-movie-edit-id]")!.getBoundingClientRect();
          return panel.left >= bounds.left && panel.right <= bounds.right && panel.bottom <= bounds.bottom
            && panel.top >= editBounds.bottom + 8;
        }), String(width)).toBe(true);
      }
      expect(await change.evaluate(button => {
        const rect = button.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
      }), String(width)).toBe(true);
      await card.locator("summary").click();
    }
    expect(writes).toEqual([]);
  });
}

test("incomplete TMDB statistics can be retried without losing the film catalog", async ({ page }) => {
  const { movies, movie, writes } = await adminMovieFixture(page, { incompleteQualityOnce: true });
  await movies.getByText("Import films from TMDB", { exact: true }).click();
  await expect(movies.getByText("Could not load TMDB catalog quality.")).toBeVisible();
  await movies.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(movies.getByText("Linked films / full catalog: 0/1", { exact: false })).toBeVisible();
  await expect(movies.getByRole("heading", { name: movie.title, exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

test("Admin can change a film publication status", async ({ page }) => {
  const { movie, movies, writes } = await adminMovieFixture(page);
  const card = movies.getByRole("listitem").filter({ hasText: movie.title });
  await card.locator("summary").click();
  await card.getByRole("button", { name: "Change status" }).click();
  await expect(card).toContainText("Unpublished");
  expect(writes.find(write => write.path === `/api/admin/movies/${movie.id}`)?.data).toEqual({ title: movie.title, published: false });
});

test("the open add-film form stays above catalog search and cards", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { movies, writes } = await adminMovieFixture(page);
  const heading = movies.getByRole("heading", { name: "Film database", exact: true });
  const add = movies.locator("summary").filter({ hasText: "Add film" });
  const panel = add.locator("..").locator(":scope > div");
  const search = movies.getByRole("search");
  const cards = movies.getByRole("list", { name: "Catalog films" });

  await expect(add.locator("..")).toHaveCSS("position", "static");
  await add.click();
  for (const width of [1440, 1920, 1200, 1199, 1024, 768, 767, 393, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const [titleBox, addBox, panelBox, searchBox, cardsBox] = await Promise.all(
      [heading, add, panel, search, cards].map(element => element.boundingBox()),
    );
    expect(titleBox!.y + titleBox!.height, `Heading overlaps Add film at ${width}px`).toBeLessThanOrEqual(addBox!.y);
    expect(panelBox!.y + panelBox!.height, `Form overlaps search at ${width}px`).toBeLessThanOrEqual(searchBox!.y);
    expect(searchBox!.y + searchBox!.height, `Search overlaps cards at ${width}px`).toBeLessThanOrEqual(cardsBox!.y);
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  }
  await add.click();
  await expect(panel).toBeHidden();
  await expect(search).toBeVisible();
  expect(writes).toEqual([]);
});

test("the Ukrainian add-film editor fits the catalog at desktop zoom", async ({ page, baseURL }) => {
  // A 1920px screen at 125% zoom leaves about 1536 CSS pixels.
  await page.setViewportSize({ width: 1536, height: 768 });
  const hostedBaseURL = baseURL?.startsWith("https://") ? `${baseURL.replace(/\/$/, "")}/` : undefined;
  const { movies, writes } = await adminMovieFixture(page, { hostedBaseURL, lang: "uk" });
  const heading = movies.getByRole("heading", { name: "База фільмів", exact: true });
  const add = movies.locator("summary").filter({ hasText: "Додати фільм" });
  const importTmdb = movies.locator("summary").filter({ hasText: /^Імпорт фільмів із TMDB$/ });
  const panel = add.locator("..").locator(":scope > div");
  const title = panel.getByLabel("Назва фільму", { exact: true });
  const tmdbIds = movies.getByRole("textbox", { name: "TMDB ID", exact: true });
  const search = movies.getByRole("search");
  const cards = movies.getByRole("list", { name: "Фільми каталогу" });

  await expect(cards).toBeVisible();
  const [closedHeading, closedAdd] = await Promise.all([heading.boundingBox(), add.boundingBox()]);
  expect(closedHeading!.x + closedHeading!.width).toBeLessThan(closedAdd!.x);

  await add.press("Enter");
  await title.fill("Тестова назва");
  await expect(tmdbIds).toBeHidden();
  for (const width of [1536, 393]) {
    await page.setViewportSize({ width, height: 768 });
    await expectStacked(page, width, [panel, search, cards]);
    await expect(title).toHaveValue("Тестова назва");
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  }
  await panel.getByRole("button", { name: "Скасувати", exact: true }).click();
  await expect(title).toBeHidden();
  await expect(add).toBeFocused();
  await expect(search).toBeVisible();
  await importTmdb.press("Enter");
  await expect(tmdbIds).toBeVisible();
  await expect(title).toBeHidden();
  const importPanel = importTmdb.locator("..").locator(":scope > div");
  await add.press("Enter");
  await expect(title).toHaveValue("");
  for (const width of [320, 393, 768, 1199, 1200, 1536]) {
    await page.setViewportSize({ width, height: 768 });
    await expectStacked(page, width, [panel, importPanel, search, cards]);
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  }
  await tmdbIds.fill("550");
  await importTmdb.press("Enter");
  await expect(tmdbIds).toBeHidden();
  await expect(title).toBeVisible();
  await importTmdb.press("Enter");
  await expect(tmdbIds).toHaveValue("550");
  expect(writes).toEqual([]);
});

test("long film credits grow without covering the editor actions", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const people = Array.from({ length: 60 }, (_, index) => ({
    id: 100 + index,
    name: `Cast member with a long name ${index + 1}`,
    characterName: null,
    castOrder: index,
  }));
  const { movies, writes } = await adminMovieFixture(page, {
    hostedBaseURL: baseURL?.startsWith("https://") ? `${baseURL.replace(/\/$/, "")}/` : undefined,
    details: { actors: people, directors: people.slice(0, 12) },
  });
  await movies.getByRole("button", { name: "Edit Film", exact: true }).click();
  const editCredits = movies.locator("summary").filter({ hasText: "Change Actors / Director" });
  const actorList = movies.getByText(people.map(person => person.name).join(" · "), { exact: true });
  const actorRow = actorList.locator("..");
  const directorList = movies.getByText(people.slice(0, 12).map(person => person.name).join(" · "), { exact: true });
  const save = movies.getByRole("button", { name: "Save", exact: true });
  const remove = movies.getByRole("button", { name: "Delete", exact: true });
  const additional = movies.locator("summary").filter({ hasText: "Additional film data" });

  for (const width of [1907, 1440, 1200, 393]) {
    await page.setViewportSize({ width, height: 900 });
    const [names, row, directors, saveButton, removeButton, extraFields] = await Promise.all(
      [actorList, actorRow, directorList, save, remove, additional].map(element => element.boundingBox()),
    );
    expect(directors!.y + directors!.height, `Director credits at ${width}px`).toBeLessThan(row!.y);
    expect(names!.y, `Actor credits at ${width}px`).toBeGreaterThan(row!.y);
    expect(names!.y + names!.height, `Actor credits at ${width}px`).toBeLessThan(row!.y + row!.height);
    expect(row!.y + row!.height).toBeLessThan(Math.min(saveButton!.y, removeButton!.y));
    expect(Math.max(saveButton!.y + saveButton!.height, removeButton!.y + removeButton!.height)).toBeLessThanOrEqual(extraFields!.y);
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await editCredits.click();
  await expect(movies.getByRole("group", { name: "Cast", exact: true })).toBeVisible();
  await additional.click();
  await movies.getByRole("textbox", { name: "IMDb ID", exact: true }).fill("tt1234567");
  await save.click({ trial: true });
  await remove.click({ trial: true });
  expect(writes).toEqual([]);
});

test("Admin can replace the genre selection when editing a film", async ({ page }) => {
  const { movie, movies, writes } = await adminMovieFixture(page);
  const row = movies.getByRole("listitem").filter({ hasText: movie.title });
  await row.getByRole("button", { name: "Edit Film", exact: true }).click();

  await movies.locator("summary").filter({ hasText: "Change Genre" }).click();
  const drama = movies.getByRole("checkbox", { name: "Drama", exact: true });
  const comedy = movies.getByRole("checkbox", { name: "Comedy", exact: true });
  await expect(drama).toBeChecked();
  await expect(comedy).not.toBeChecked();
  await drama.uncheck();
  await comedy.check();
  await movies.getByRole("button", { name: "Save", exact: true }).click();

  await expect(row.getByRole("button", { name: "Edit Film", exact: true })).toBeFocused();
  expect(writes.find(write => write.path === `/api/admin/movies/${movie.id}`)?.data).toMatchObject({ genreIds: [8] });
});

test("Admin can edit actor, director, and producer credits", async ({ page }) => {
  const { movie, movies, writes } = await adminMovieFixture(page);
  const importTmdb = movies.locator("summary").filter({ hasText: "Import films from TMDB" });
  await importTmdb.click();
  await expect(movies.getByText("Missing original language: 1")).toBeVisible();
  await importTmdb.click();
  const row = movies.getByRole("listitem").filter({ hasText: movie.title });
  await row.getByRole("button", { name: "Edit Film", exact: true }).click();
  const language = movies.getByRole("textbox", { name: /^Original language/ });
  await expect(language).toHaveValue("ja");
  await language.fill("fr");

  await movies.locator("summary").filter({ hasText: "Change Actors / Director" }).click();
  const credits = movies.getByRole("region", { name: "Cast & Crew" });
  for (const [type, label, person] of [["actor", "Cast", "Test Actor"], ["director", "Directors", "Test Director"], ["producer", "Producers", "Test Producer"]] as const) {
    const group = credits.getByRole("group", { name: label });
    const personSearch = group.getByLabel(`Find a person · ${label}`);
    await personSearch.fill(person);
    await personSearch.press("Enter");
    await group.getByRole("list", { name: `${label} · Search results` }).getByRole("button", { name: "Add", exact: true }).click();
  }
  await credits.getByLabel("Character name").fill("The Lead");
  await credits.getByLabel("Cast order").fill("2");
  await movies.getByRole("button", { name: "Save", exact: true }).click();

  await expect(row.getByRole("button", { name: "Edit Film", exact: true })).toBeFocused();
  expect(writes.find(write => write.path === `/api/admin/movies/${movie.id}`)?.data).toMatchObject({
    originalLanguage: "fr",
    actorCredits: [{ actorId: 31, characterName: "The Lead", castOrder: 2 }],
    directorIds: [32],
    producerIds: [33],
  });
});

test("Admin film controls are locked during save and the failed draft can be retried", async ({ page }) => {
  const { movie, movies, writes } = await adminMovieFixture(page);
  const row = movies.getByRole("listitem").filter({ hasText: movie.title });
  const edit = row.getByRole("button", { name: "Edit Film", exact: true });
  let releaseSave!: () => void;
  const pendingSave = new Promise<void>(resolve => { releaseSave = resolve; });
  let rejectedSaves = 0;
  await page.route(`**/api/admin/movies/${movie.id}`, async route => {
    if (route.request().method() !== "PUT" || rejectedSaves > 0) return route.fallback();
    rejectedSaves++;
    await pendingSave;
    await route.fulfill({ status: 503, json: {} });
  });
  await edit.click();
  const title = movies.getByRole("textbox", { name: "Film title", exact: true });
  const save = movies.getByRole("button", { name: "Save", exact: true });
  await title.fill("Updated fixture film");
  await movies.locator("summary").filter({ hasText: "Change Genre" }).click();
  const drama = movies.getByRole("checkbox", { name: "Drama", exact: true });
  await expect(drama).toBeEnabled();

  try {
    await save.click();
    await expect.poll(() => rejectedSaves).toBe(1);
    await expect(title).toBeDisabled();
    await expect(drama).toBeDisabled();
    await expect(movies.getByRole("button", { name: "Cancel", exact: true })).toBeDisabled();
  } finally {
    releaseSave();
  }

  await expect(movies.getByText("Could not save the film.", { exact: true })).toBeVisible();
  await expect(title).toHaveValue("Updated fixture film");
  await expect(drama).toBeEnabled();
  await save.click();
  await expect(title).toBeHidden();
  expect(writes).toEqual([{ path: `/api/admin/movies/${movie.id}`, data: expect.objectContaining({ title: "Updated fixture film", genreIds: [7] }) }]);
});

test("single TMDB sync rejects malformed IDs and submits the exact valid ID", async ({ page }) => {
  const { movie, movies, writes } = await adminMovieFixture(page);
  await movies.locator("summary").filter({ hasText: "More actions" }).click();
  const field = movies.getByRole("textbox", { name: `TMDB ID ${movie.title}`, exact: true });
  const sync = movies.getByRole("button", { name: "Sync TMDB", exact: true });
  for (const invalid of ["550abc", "1.5", "1e3", "0", "-1", "Infinity", "9007199254740992", ""]) {
    await field.fill(invalid);
    await sync.click();
    await expect(movies.getByRole("alert")).toHaveText("Enter a valid TMDB ID.");
    expect(writes, `Invalid ID ${invalid} must not reach a mutation`).toEqual([]);
  }
  await field.fill("000550");
  await sync.click();
  await expect(movies.getByRole("status").filter({ hasText: "TMDB updated" })).toBeVisible();
  expect(writes).toEqual([{ path: `/api/admin/movies/${movie.id}/tmdb-sync`, data: { tmdbId: 550, syncSimilar: true } }]);
});

test("TMDB candidate selection only fills the ID until the admin explicitly syncs", async ({ page }) => {
  const { movie, movies, writes, candidateSearches } = await adminMovieFixture(page);
  const row = movies.getByRole("listitem").filter({ hasText: movie.title });
  await row.locator("summary").click();
  await row.getByRole("button", { name: "Find TMDB matches", exact: true }).click();
  const candidate = row.getByRole("button", { name: /Strict ID film · 2026 · 672/ });
  await expect(candidate).toBeVisible();
  expect(candidateSearches).toEqual([`/api/admin/movies/${movie.id}/tmdb-candidates`]);
  expect(writes).toEqual([]);

  await candidate.click();
  const field = row.getByRole("textbox", { name: `TMDB ID ${movie.title}`, exact: true });
  await expect(field).toHaveValue("672");
  expect(writes).toEqual([]);

  await row.getByRole("button", { name: "Sync TMDB", exact: true }).click();
  await expect(movies.getByRole("status").filter({ hasText: "TMDB updated" })).toBeVisible();
  expect(writes).toEqual([{ path: `/api/admin/movies/${movie.id}/tmdb-sync`, data: { tmdbId: 672, syncSimilar: true } }]);
});

test("TMDB candidate search explains when the server integration is not configured", async ({ page }) => {
  const { movie, movies, writes } = await adminMovieFixture(page, { candidateStatus: 503 });
  const row = movies.getByRole("listitem").filter({ hasText: movie.title });
  await row.locator("summary").click();
  await row.getByRole("button", { name: "Find TMDB matches", exact: true }).click();
  await expect(row.getByRole("alert")).toHaveText("TMDB integration is not configured. Add TMDB_API_KEY to the Edge Function secrets.");
  expect(writes).toEqual([]);
});

test("batch TMDB import rejects the whole invalid input and deduplicates valid IDs", async ({ page }) => {
  const { movies, writes } = await adminMovieFixture(page);
  await movies.locator("summary").filter({ hasText: "Import films from TMDB" }).click();
  const field = movies.getByRole("textbox", { name: "TMDB IDs", exact: true });
  const submit = movies.getByRole("button", { name: "Import IDs", exact: true });
  for (const invalid of ["550abc 603", "550,1.5", "550 9007199254740992", "550,0", "550,-1", "550,1e3", "", Array.from({ length: 21 }, (_, index) => index + 1).join(",")]) {
    await field.fill(invalid);
    await submit.click();
    await expect(movies.getByRole("alert")).toHaveText("Enter 1 to 20 valid TMDB IDs.");
    expect(writes, `Invalid batch ${invalid} must not submit a partial list`).toEqual([]);
  }
  await field.fill("000550, 603 550 603");
  await submit.click();
  await expect(movies.getByRole("status").filter({ hasText: "Import completed" })).toBeVisible();
  expect(writes).toEqual([{ path: "/api/admin/movies/tmdb-import", data: { tmdbIds: [550, 603], syncSimilar: true } }]);
});

test("bulk TMDB sync validates unique ID pairs and submits them through the sync route", async ({ page }) => {
  const { movies, writes } = await adminMovieFixture(page);
  await movies.locator("summary").filter({ hasText: "Import films from TMDB" }).click();
  const form = movies.getByRole("form", { name: "Bulk catalog sync" });
  const field = form.getByRole("textbox", { name: "Film ID pairs" });
  const submit = form.getByRole("button", { name: "Sync pairs" });
  await expect(form.getByRole("link", { name: "Open CSV with 50 verified pairs" })).toHaveAttribute("href", "https://raw.githubusercontent.com/anton5267/rewind-letterboxd/master/docs/project/TMDB_VERIFIED_CROSSWALK.csv");
  const invalidInputs = ["", "1,abc", "0,550", "1,550\n1,603", "1,550\n2,550", Array.from({ length: 51 }, (_, index) => `${index + 1},${index + 1000}`).join("\n")];
  for (const invalid of invalidInputs) {
    await field.fill(invalid);
    await submit.click();
    await expect(form.getByRole("alert")).toHaveText("Enter 1–50 pairs with unique positive REWIND and TMDB IDs.");
    expect(writes).toEqual([]);
  }
  await field.fill("940001,550");
  await submit.click();
  const confirmation = page.getByRole("alertdialog", { name: "Bulk catalog sync" });
  await expect(confirmation).toHaveAccessibleDescription("Confirm sync of these catalog records (1)");
  await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
  expect(writes).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(confirmation).toBeHidden();
  await expect(submit).toBeFocused();
  await expect(field).toHaveValue("940001,550");
  expect(writes).toEqual([]);
  await field.fill("movie_id,tmdb_id\n000940001,000550\n940002,603");
  await submit.click();
  await expect(confirmation).toHaveAccessibleDescription("Confirm sync of these catalog records (2)");
  expect(writes).toEqual([]);
  await confirmation.getByRole("button", { name: "Sync pairs", exact: true }).click();
  await expect(form.getByRole("status")).toHaveText("Bulk sync finished: 2/2");
  expect(writes).toEqual([{ path: "/api/admin/movies/tmdb-sync/batch", data: { movies: [{ movieId: 940001, tmdbId: 550 }, { movieId: 940002, tmdbId: 603 }], syncSimilar: false } }]);
});

test("verified TMDB crosswalk loads into the form without submitting a mutation", async ({ page }) => {
  const { movies, writes } = await adminMovieFixture(page);
  await movies.locator("summary").filter({ hasText: "Import films from TMDB" }).click();
  const form = movies.getByRole("form", { name: "Bulk catalog sync" });
  const csvUrl = "https://raw.githubusercontent.com/anton5267/rewind-letterboxd/master/docs/project/TMDB_VERIFIED_CROSSWALK.csv";
  const field = form.getByRole("textbox", { name: "Film ID pairs" });
  const load = form.getByRole("button", { name: "Load verified pairs", exact: true });
  await field.fill("940003,123");
  await expect(load).toBeDisabled();
  await field.fill("");
  await page.route(csvUrl, route => route.fulfill({
    status: 200,
    headers: { "access-control-allow-origin": "*", "content-type": "text/csv; charset=utf-8" },
    body: "movie_id,tmdb_id\n940001,1084242\n940002,840464\n",
  }));
  await load.click();
  await expect(field).toHaveValue("940001,1084242\n940002,840464");
  await expect(form.getByRole("status")).toHaveText("2 verified pairs loaded. Review them before syncing.");
  const preview = form.getByRole("table", { name: "TMDB pair review" });
  await expect(preview.getByRole("row").filter({ hasText: "Strict ID film (2026)" })).toContainText("1084242");
  await expect(preview.getByRole("link", { name: "1084242" })).toHaveAttribute("href", "https://www.themoviedb.org/movie/1084242");
  await expect(preview.getByRole("row").filter({ hasText: "Film not found (940002)" })).toContainText("840464");
  expect(writes).toEqual([]);
  await field.fill("940001,1084242");
  await expect(preview).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("failed verified crosswalk load leaves the form unchanged", async ({ page }) => {
  const { movies, writes } = await adminMovieFixture(page);
  await movies.locator("summary").filter({ hasText: "Import films from TMDB" }).click();
  const form = movies.getByRole("form", { name: "Bulk catalog sync" });
  await page.route("https://raw.githubusercontent.com/anton5267/rewind-letterboxd/master/docs/project/TMDB_VERIFIED_CROSSWALK.csv", route => route.fulfill({ status: 503, body: "unavailable" }));
  await form.getByRole("button", { name: "Load verified pairs", exact: true }).click();
  await expect(form.getByRole("alert")).toHaveText("Could not prepare the verified pair review. The list was not changed.");
  await expect(form.getByRole("textbox", { name: "Film ID pairs" })).toHaveValue("");
  expect(writes).toEqual([]);
});

test("bulk TMDB sync chunks requests and reports unknown outcomes without auto-retrying", async ({ page }) => {
  const { movies, writes, failBatchSyncRequest } = await adminMovieFixture(page);
  failBatchSyncRequest(2);
  await movies.locator("summary").filter({ hasText: "Import films from TMDB" }).click();
  const form = movies.getByRole("form", { name: "Bulk catalog sync" });
  const pairs = Array.from({ length: 21 }, (_, index) => `${index + 1},${index + 1000}`).join("\n");
  await form.getByRole("textbox", { name: "Film ID pairs" }).fill(pairs);
  await form.getByRole("button", { name: "Sync pairs" }).click();
  await page.getByRole("alertdialog", { name: "Bulk catalog sync" }).getByRole("button", { name: "Sync pairs", exact: true }).click();
  await expect(form.getByRole("alert")).toHaveText("A batch did not return a response. Check movie data before retrying unconfirmed pairs.: 20/21");
  await expect(form.getByText("The outcome for these pairs is unknown; check them in the catalog first:")).toBeVisible();
  await expect(form.getByText("21 → 1020")).toBeVisible();
  expect(writes).toHaveLength(2);
  expect(writes[0]?.data).toMatchObject({ movies: expect.arrayContaining([{ movieId: 1, tmdbId: 1000 }, { movieId: 20, tmdbId: 1019 }]), syncSimilar: false });
  expect(writes[1]?.data).toEqual({ movies: [{ movieId: 21, tmdbId: 1020 }], syncSimilar: false });
});

for (const width of [320, 393, 1200, 1440]) {
  test(`poster and additional film data remain clickable while expanded at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { movie, movies, writes } = await adminMovieFixture(page);
    const posterUrl = "https://poster-fixture.invalid/new.webp";
    await page.route(posterUrl, route => route.abort());
    await movies.getByRole("listitem").filter({ hasText: movie.title }).getByRole("button", { name: "Edit Film", exact: true }).click();
    await movies.locator("summary").filter({ hasText: "Change poster URL" }).click();
    const poster = movies.getByRole("textbox", { name: "Poster URL", exact: true });
    await poster.click();
    await poster.fill(posterUrl);
    const additional = movies.locator("summary").filter({ hasText: "Additional film data" });
    await additional.click();
    const imdb = movies.getByRole("textbox", { name: "IMDb ID", exact: true });
    await imdb.click();
    await imdb.fill("tt1234567");
    const save = movies.getByRole("button", { name: "Save", exact: true });
    const deleteAction = movies.getByRole("button", { name: "Delete", exact: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const additionalBounds = (await additional.locator("..").boundingBox())!;
    const footerBounds = (await page.getByRole("contentinfo").boundingBox())!;
    expect(additionalBounds.y + additionalBounds.height).toBeLessThanOrEqual(footerBounds.y);
    await deleteAction.click({ trial: true, timeout: 5000 });
    await save.click({ timeout: 5000 });
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].data).toMatchObject({ photoUrl: posterUrl, imdbId: "tt1234567" });
  });
}

for (const width of [320, 1440]) {
  test(`admin film edit focuses the form and cancel returns to its row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { movie, movies, writes } = await adminMovieFixture(page);
    const row = movies.getByRole("listitem").filter({ hasText: movie.title });
    const edit = row.getByRole("button", { name: "Edit Film", exact: true });
    await edit.focus();
    await edit.press("Enter");
    const title = movies.getByRole("textbox", { name: "Film title", exact: true });
    await expect(title).toBeFocused();
    await expect(title).toHaveValue(movie.title);
    await expect(title).toBeInViewport();
    const focusedLayout = await title.evaluate(element => ({ top: element.getBoundingClientRect().top, headerBottom: document.querySelector("header")!.getBoundingClientRect().bottom }));
    expect(focusedLayout.top).toBeGreaterThanOrEqual(focusedLayout.headerBottom);
    await page.keyboard.press("Tab");
    await expect(movies.getByLabel("Duration", { exact: true })).toBeFocused();
    await movies.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(edit).toBeFocused();
    await movies.locator("summary").filter({ hasText: "Add film" }).click();
    await expect(title).toHaveValue("");
    expect(writes).toEqual([]);
  });
}

for (const { lang, edit, language } of [
  { lang: "uk", edit: "Редагувати фільм", language: /^Оригінальна мова/ },
  { lang: "en", edit: "Edit Film", language: /^Original language/ },
] as const) {
  test(`the ${lang} original-language label stays inside the film editor`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const { movies, writes } = await adminMovieFixture(page, {
      lang,
      hostedBaseURL: baseURL?.startsWith("https://") ? `${baseURL.replace(/\/$/, "")}/` : undefined,
    });
    await movies.getByRole("button", { name: edit, exact: true }).click();
    const input = movies.getByRole("textbox", { name: language });
    await expect(input).toHaveValue("ja");
    for (const width of [1440, 1907, 1360, 1200, 1199, 768, 393, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const { content, panel } = await input.evaluate(element => {
        const label = element.closest("label")!;
        const range = document.createRange();
        range.selectNodeContents(label);
        const { left, right } = range.getBoundingClientRect();
        const bounds = element.closest("form")!.parentElement!.getBoundingClientRect();
        return { content: { left, right }, panel: { left: bounds.left, right: bounds.right } };
      });
      expect(content.left, `Language field at ${width}px`).toBeGreaterThanOrEqual(panel.left);
      expect(content.right, `Language field at ${width}px`).toBeLessThanOrEqual(panel.right);
      await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
    }
    expect(writes).toEqual([]);
  });
}

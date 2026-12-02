import { expect, test, type Page } from "@playwright/test";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

const film = {
  id: 35, title: "Dune", releaseDate: "2021-10-22", durationMinutes: 155,
  photoUrl: null, backdropUrl: null, trailerUrl: null, genres: [], actors: [],
  directors: [], producers: [], externalRatings: [], similarMovies: [],
};
const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 12 };

async function installFixture(page: Page, watched = false) {
  let watchlisted = false;
  let watchedOn: string | null = null;
  let dateReads = 0;
  const flagWrites: string[] = [];
  const dateWrites: string[] = [];
  await installHostedAuthFixture(page.context());
  await seedHostedAuthSession(page.context(), "fixture-access-7");
  await page.route(url => Boolean(appApiPath(url.pathname)), route => {
    const request = route.request();
    const pathname = appApiPath(new URL(request.url()).pathname);
    const method = request.method();
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 7, username: "film-reader", role: "USER" } });
    if (pathname === "/api/movies/35/details") return route.fulfill({ json: { ...film, myFlags: { watchlist: watchlisted, watched, favorites: false } } });
    if (pathname === "/api/movies/35/reviews/me") return route.fulfill({ status: 204 });
    if (pathname === "/api/movies/35/rating/me") return route.fulfill({ json: { rating: 0 } });
    if (pathname === "/api/lists/my") return route.fulfill({ json: [] });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/movies/35/watchlist" && (method === "POST" || method === "DELETE")) {
      flagWrites.push(method);
      if (flagWrites.length !== 2) return route.fulfill({ status: 503, json: {} });
      watchlisted = method === "POST";
      return route.fulfill({ status: 204 });
    }
    if (pathname === "/api/movies/35/watched-date" && method === "GET") {
      dateReads += 1;
      if (dateReads === 1) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { watchedOn } });
    }
    if (pathname === "/api/movies/35/watched-date" && method === "PUT") {
      const { watchedOn: newDate } = request.postDataJSON() as { watchedOn: string };
      dateWrites.push(newDate);
      if (dateWrites.length === 1) return route.fulfill({ status: 503, json: {} });
      watchedOn = newDate;
      return route.fulfill({ status: 204 });
    }
    if (method !== "GET") throw new Error(`Unexpected ${method} ${pathname}`);
    return route.fulfill({ json: emptyPage });
  });
  return { flagWrites, dateWrites, dateReads: () => dateReads };
}

for (const width of [393, 1440]) {
  test(`watchlist errors and success stay with the current action at ${width}px`, async ({ page }) => {
    const api = await installFixture(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/en/films/35");
    const mobile = width === 393;
    if (mobile) await page.getByRole("button", { name: "My actions", exact: true }).click();
    const surface = mobile ? page.getByRole("dialog", { name: "Dune" }) : page.getByRole("main");
    const action = surface.getByRole("button", { name: "Watchlist", exact: true });
    const error = surface.getByRole("alert").filter({ hasText: "Could not update the list." });
    const success = surface.getByRole("status").filter({ hasText: "Saved." });

    await action.click();
    await expect(error).toBeVisible();
    await expect(action).toHaveAttribute("aria-pressed", "false");
    await action.click();
    await expect(success).toBeVisible();
    await expect(error).toHaveCount(0);
    await expect(action).toHaveAttribute("aria-pressed", "true");

    await action.click();
    await expect(error).toBeVisible();
    await expect(success).toHaveCount(0);
    await expect(action).toHaveAttribute("aria-pressed", "true");
    expect(api.flagWrites).toEqual(["POST", "POST", "DELETE"]);
  });
}

test("watched date retry resubmits an unsaved date instead of reloading it", async ({ page }) => {
  const api = await installFixture(page, true);
  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto("/en/films/35");
  const openActions = page.getByRole("button", { name: "My actions", exact: true });
  await openActions.click();
  const dialog = page.getByRole("dialog", { name: "Dune" });
  const loadError = dialog.getByRole("alert").filter({ hasText: "Could not load the watched date." });
  await expect(loadError).toBeVisible();
  await loadError.getByRole("button", { name: "Retry loading the date" }).click();
  await expect(loadError).toHaveCount(0);
  await expect.poll(api.dateReads).toBe(2);

  await dialog.getByRole("button", { name: /^Change watched date:/ }).click();
  const date = dialog.getByLabel("Date", { exact: true });
  await date.fill("2021-10-22");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const saveError = dialog.getByRole("alert").filter({ hasText: "Could not save the watched date." });
  await expect(saveError).toBeVisible();
  await expect(date).toHaveValue("2021-10-22");
  await saveError.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Watched date saved." })).toBeVisible();
  expect(api.dateReads()).toBe(2);
  expect(api.dateWrites).toEqual(["2021-10-22", "2021-10-22"]);

  await openActions.click();
  await expect(dialog.getByRole("button", { name: "Change watched date: 22 October 2021" })).toBeVisible();
});

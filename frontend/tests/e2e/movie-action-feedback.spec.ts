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
  await page.context().route(url => Boolean(appApiPath(url.pathname)), route => {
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

  test(`confirmed film flags stay usable when a details reload would fail at ${width}px`, async ({ page }) => {
    await installFixture(page);
    let detailsReads = 0;
    const writes: string[] = [];
    await page.route(url => appApiPath(url.pathname) === "/api/movies/35/details", route => {
      detailsReads++;
      return detailsReads === 1
        ? route.fulfill({ json: { ...film, myFlags: { watchlist: false, watched: false, favorites: false } } })
        : route.fulfill({ status: 503, json: {} });
    });
    await page.route(url => /^\/api\/movies\/35\/(watchlist|watched|favorite)$/.test(appApiPath(url.pathname)), route => {
      const request = route.request();
      writes.push(`${request.method()} ${new URL(request.url()).pathname.split("/").at(-1)}`);
      return route.fulfill({ status: 204 });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/en/films/35");
    const mobile = width === 393;
    if (mobile) await page.getByRole("button", { name: "My actions", exact: true }).click();
    const main = page.getByRole("main");
    const surface = mobile ? page.getByRole("dialog", { name: "Dune" }) : main;
    for (const name of ["Watchlist", "Watched", mobile ? "Like" : "Favorite"]) {
      const action = surface.getByRole("button", { name, exact: true });
      await action.click();
      await expect(action).toHaveAttribute("aria-pressed", "true");
      await expect(surface.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
      await expect(main.getByRole("heading", { name: "Dune", level: 1 })).toBeVisible();
      await action.click();
      await expect(action).toHaveAttribute("aria-pressed", "false");
    }
    expect(detailsReads).toBe(1);
    expect(writes).toEqual(["POST watchlist", "DELETE watchlist", "POST watched", "DELETE watched", "POST favorite", "DELETE favorite"]);
  });
}

test("a delayed film response preserves a watchlist change confirmed while it was loading", async ({ page }) => {
  await installFixture(page);
  let delayDetails = false;
  let releaseDetails = () => {};
  const pendingDetails = new Promise<void>(resolve => { releaseDetails = resolve; });
  const isDetails = (url: URL) => appApiPath(url.pathname) === "/api/movies/35/details";
  await page.route(isDetails, async route => {
    const refresh = delayDetails;
    if (refresh) await pendingDetails;
    return route.fulfill({ json: { ...film, myFlags: { watchlist: false, watched: false, favorites: refresh } } });
  });
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/reviews/me", route =>
    delayDetails ? route.fulfill({ status: 204 }) : route.fulfill({ status: 503, json: {} }));
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/watchlist", route => route.fulfill({ status: 204 }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/films/35");

  const main = page.getByRole("main");
  const retry = main.locator("[aria-labelledby='reviews-title']").getByRole("button", { name: "Retry", exact: true });
  await expect(retry).toBeVisible();
  delayDetails = true;
  await Promise.all([page.waitForRequest(request => isDetails(new URL(request.url()))), retry.click()]);
  const watchlist = main.getByRole("button", { name: "Watchlist", exact: true });
  try {
    await watchlist.click();
    await expect(watchlist).toHaveAttribute("aria-pressed", "true");
  } finally {
    releaseDetails();
  }
  await expect(main.getByRole("button", { name: "Favorite", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(watchlist).toHaveAttribute("aria-pressed", "true");
});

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

for (const scope of ["accounts", "films"] as const) test(`switching ${scope} discards a pending movie review deletion`, async ({ page, context }) => {
  await installFixture(page);
  const deletions: string[] = [];
  await context.route(url => /\/api\/(users\/me|movies\/3[56]\/(details|reviews\/me)|reviews\/\d+)$/.test(url.pathname), route => {
    const request = route.request();
    const pathname = appApiPath(new URL(request.url()).pathname);
    const id = request.headers().authorization?.endsWith("6") ? 6 : 7;
    if (pathname === "/api/users/me") return route.fulfill({ json: { id, username: `reviewer-${id}`, role: "USER" } });
    if (pathname === "/api/movies/35/details") return route.fulfill({ json: film });
    if (pathname === "/api/movies/36/details") return route.fulfill({ json: { ...film, id: 36, title: "Arrival", similarMovies: [film] } });
    if (pathname.endsWith("/reviews/me")) {
      const isDune = pathname.includes("/35/");
      const reviewId = (isDune ? 700 : 800) + id;
      if (deletions.includes(`/api/reviews/${reviewId}`)) return route.fulfill({ status: 204 });
      return route.fulfill({ json: { id: reviewId, content: `${isDune ? "Dune" : "Arrival"} review from account ${id}`, rating: 4 } });
    }
    if (request.method() === "DELETE") {
      deletions.push(pathname);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: {} });
  });

  await page.goto(scope === "films" ? "/en/films/36" : "/en/films/35");
  if (scope === "films") await page.getByRole("link", { name: "Dune", exact: true }).click();
  await expect(page.getByText("Dune review from account 7", { exact: true })).toBeVisible();
  const deleteReview = page.getByRole("button", { name: "Delete review", exact: true });
  await deleteReview.click();
  const confirmation = page.getByRole("alertdialog", { name: "Delete review", exact: true });
  await expect(confirmation).toBeVisible();

  if (scope === "accounts") {
    const other = await context.newPage();
    await other.goto("/en/email-action/#rewind_action=signup&type=email&token_hash=fixture-next-account");
    await other.getByRole("button", { name: "Confirm email", exact: true }).click();
    await expect(other).toHaveURL(/\/en\/films\/?$/);
    await expect(page.getByText("Dune review from account 6", { exact: true })).toBeVisible();
  } else {
    await page.goBack();
    await expect(page.getByText("Arrival review from account 7", { exact: true })).toBeVisible();
  }
  await expect(confirmation).toBeHidden();
  expect(deletions).toEqual([]);

  await deleteReview.click();
  await confirmation.getByRole("button", { name: "Delete review", exact: true }).click();
  await expect.poll(() => deletions).toEqual([scope === "accounts" ? "/api/reviews/706" : "/api/reviews/807"]);
  await expect(deleteReview).toHaveCount(0);
});

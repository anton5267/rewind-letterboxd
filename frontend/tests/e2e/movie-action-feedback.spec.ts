import { expect, test, type Page } from "@playwright/test";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

const film = {
  id: 35, title: "Dune", releaseDate: "2021-10-22", durationMinutes: 155,
  photoUrl: null, backdropUrl: null, trailerUrl: null, genres: [], actors: [],
  directors: [], producers: [], externalRatings: [], similarMovies: [],
};
const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 12 };

test("catalog film requests only the TMDB backdrop sized for the viewport", async ({ page }) => {
  await installFixture(page);
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/details", route => route.fulfill({
    json: { ...film, backdropUrl: "https://image.tmdb.org/t/p/original/catalog-backdrop.jpg" },
  }));
  const requests: string[] = [];
  await page.route(/image\.tmdb\.org\/t\/p\/[^/]+\/catalog-backdrop\.jpg$/, route => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" />' });
  });
  for (const [width, size] of [[393, "w780"], [1440, "w1280"]] as const) {
    await page.goto("about:blank");
    requests.length = 0;
    await page.setViewportSize({ width, height: 900 });
    await page.goto("./en/films/35/");
    const backdrop = page.locator("main img[class*=heroBackdrop]");
    await expect.poll(() => backdrop.evaluate((img: HTMLImageElement) => new URL(img.currentSrc).pathname))
      .toBe(`/t/p/${size}/catalog-backdrop.jpg`);
    expect(requests).toEqual([`/t/p/${size}/catalog-backdrop.jpg`]);
  }
});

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

test("the film synopsis shows the localized catalog genre for film 35", async ({ page }) => {
  await installFixture(page);
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/details", route => route.fulfill({ json: {
    ...film,
    title: "Return to Silent Hill",
    tmdbId: 680493,
    shortPlot: "A man returns to a town haunted by his past.",
    genres: [{ id: 10, name: "Horror" }, { id: 12, name: "Mystery" }],
  } }));

  for (const [locale, genre, width] of [["uk", "Жахи", 320], ["en", "Horror", 393]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/${locale}/films/35`);
    const storyline = page.locator('section[aria-labelledby="storyline-title"]');
    await expect(storyline.getByRole("heading", { name: genre, exact: true })).toBeVisible();
    await expect(storyline.getByText("ACTION EPIC", { exact: true })).toHaveCount(0);
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  }
});

test("short genre stays on one line beside a long mobile film title", async ({ page, baseURL }) => {
  await installFixture(page);
  const title = "Spider-Man: Brand New Day";
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/details", route =>
    route.fulfill({ json: { ...film, title, tmdbId: 123, shortPlot: "A new adventure.", genres: [{ id: 1, name: "Action" }] } }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(new URL("uk/films/35/", `${baseURL!.replace(/\/$/, "")}/`).href);
  const section = page.locator('section[aria-labelledby="storyline-title"]');
  const genre = section.getByRole("heading", { name: "Бойовик" });
  await expect(genre).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 393]) {
    await page.setViewportSize({ width, height: 640 });
    expect(await genre.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getClientRects().length;
    })).toBe(1);
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
  }
});

test("a film without catalogue recommendations opens TMDB discovery for its genre", async ({ page }) => {
  await installFixture(page);
  const documentary = { id: 18, name: "Documentary", tmdbId: 99 };
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/details", route =>
    route.fulfill({ json: { ...film, title: "You Can See Everything", genres: [documentary] } }));
  await page.route(url => appApiPath(url.pathname) === "/api/genres", route =>
    route.fulfill({ json: [documentary] }));
  const discoveries: (string | null)[] = [];
  await page.route(url => appApiPath(url.pathname) === "/api/tmdb/movies/discover", route => {
    discoveries.push(new URL(route.request().url()).searchParams.get("genreId"));
    return route.fulfill({ json: { content: [], page: 1, totalPages: 0, totalResults: 0 } });
  });

  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto("/uk/films/35");
  await page.locator('section[aria-labelledby="similar-title"]').getByRole("link", { name: "Відкрити каталог TMDB" }).click();
  await expect(page).toHaveURL(/\/uk\/films\?tmdbGenreId=99#tmdb-discovery-panel$/);
  await expect(page.locator("#tmdb-discover-genre")).toHaveValue("99");
  await expect(page.locator("#tmdb-discover-title")).toBeFocused();
  expect(discoveries).toEqual(["99"]);
});

test("the mobile trailer can be tapped without activating search", async ({ page, context }) => {
  await installFixture(page);
  await page.route(url => appApiPath(url.pathname) === "/api/users/me", route => route.fulfill({ status: 401, json: {} }));
  const trailerUrl = "https://www.youtube.com/watch?v=eWHy2SY0i-M";
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/details", route => route.fulfill({ json: {
    ...film, title: "Miraculous World: Tokyo, Stellar Force", ageRating: "12+", trailerUrl,
  } }));
  await context.route(trailerUrl, route => route.fulfill({ body: "Trailer", contentType: "text/plain" }));
  for (const width of [320, 393]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/uk/films/35");
    const main = page.getByRole("main");
    const search = main.getByRole("link", { name: "Глобальний пошук", exact: true });
    const trailer = main.getByRole("link", { name: "Переглянути трейлер", exact: true });
    const heading = main.getByRole("heading", { level: 1, name: "Miraculous World: Tokyo, Stellar Force", exact: true });
    await expect(trailer).toBeVisible();
    const [trailerBox, searchBox, headingBox] = await Promise.all([trailer.boundingBox(), search.boundingBox(), heading.boundingBox()]);
    expect(trailerBox!.height).toBeGreaterThanOrEqual(44);
    expect(trailerBox!.y).toBeGreaterThanOrEqual(searchBox!.y + searchBox!.height);
    expect(trailerBox!.y + trailerBox!.height).toBeLessThanOrEqual(headingBox!.y);
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      trailer.click({ position: { x: trailerBox!.width - 7, y: 8 } }),
    ]);
    await expect(popup).toHaveURL(trailerUrl);
    await popup.close();
    await expect(page).toHaveURL(/\/uk\/films\/35\/?$/);
  }
});

test("film links to its IMDb ratings page only when the IMDb identifier is valid", async ({ page }) => {
  await installFixture(page);
  let imdbId: string | null = "tt1160419";
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/details", route =>
    route.fulfill({ json: { ...film, imdbId, externalRatings: [{ source: "TMDB", rating: 7.8 }] } }));

  for (const [lang, width, name] of [["uk", 320, "Оцінки на IMDb"], ["en", 1440, "Ratings on IMDb"]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/${lang}/films/35`);
    const imdb = page.getByRole("link", { name, exact: true });
    await expect(imdb).toBeVisible();
    await expect(imdb).toHaveAttribute("href", "https://www.imdb.com/title/tt1160419/ratings/");
    await expect(imdb).toHaveAttribute("target", "_blank");
    await expect(imdb).toHaveAttribute("rel", "noopener noreferrer");
    await expect(page.getByText("TMDB 7.8", { exact: true }).filter({ visible: true })).toBeVisible();
    expect(await page.locator("html").evaluate(element => element.scrollWidth)).toBe(width);
  }

  for (const invalidId of [null, "tt1160419/alternate"]) {
    imdbId = invalidId;
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: film.title })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ratings on IMDb", exact: true })).toHaveCount(0);
  }
});

for (const { width, dateEditor } of [{ width: 393, dateEditor: false }, { width: 1440, dateEditor: false }, { width: 393, dateEditor: true }]) {
  test(`rating waits for the user's review and recovers after a failed lookup in ${dateEditor ? "the watched-date editor" : `actions at ${width}px`}`, async ({ page }) => {
    await installFixture(page, dateEditor);
    const savedReview = { id: 80, userId: 7, username: "film-reader", content: "My existing review.", rating: 3, createdAt: "2026-10-25T00:00:00Z" };
    const writes: string[] = [];
    let reviewReads = 0;
    let release = () => {};
    const delayedReview = new Promise<void>(resolve => { release = resolve; });
    await page.route(url => appApiPath(url.pathname) === "/api/movies/35/reviews/me", async route => {
      reviewReads++;
      if (reviewReads === 1) {
        await delayedReview;
        return route.fulfill({ status: 503, json: {} });
      }
      if (reviewReads === 2) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: savedReview });
    });
    await page.route(url => appApiPath(url.pathname) === "/api/movies/35/rating", route => {
      writes.push("standalone rating");
      return route.fulfill({ status: 204 });
    });
    await page.route(url => appApiPath(url.pathname) === "/api/reviews/80", route => {
      writes.push(route.request().method());
      expect(route.request().postDataJSON()).toEqual({ rating: 5 });
      return route.fulfill({ json: { ...savedReview, rating: 5 } });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/en/films/35");
    const mobile = width === 393;
    if (mobile) await page.getByRole("button", { name: "My actions", exact: true }).click();
    const surface = mobile ? page.getByRole("dialog", { name: "Dune" }) : page.getByRole("region", { name: "My actions" });
    if (dateEditor) await surface.getByRole("button", { name: /^Change watched date/ }).click();
    const rate = surface.getByRole("button", { name: "Rate as 5", exact: true });
    try {
      await expect.poll(() => reviewReads).toBe(1);
      await expect(rate).toBeDisabled();
    } finally {
      release();
    }

    const retry = surface.getByRole("alert").filter({ hasText: "Could not load your review." }).getByRole("button", { name: "Retry" });
    await expect(retry).toBeVisible();
    await expect(rate).toBeDisabled();
    await retry.focus();
    await retry.press("Enter");
    await expect.poll(() => reviewReads).toBe(2);
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await expect(surface.locator("[data-movie-rating-focus]")).toBeFocused();
    if (mobile) await expect(rate.locator("svg")).toHaveCSS("fill", "none");
    await rate.click();
    await expect(rate).toHaveAttribute("aria-pressed", "true");
    if (mobile) await expect(rate.locator("svg")).toHaveCSS("fill", "rgb(242, 199, 119)");
    if (mobile) await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "Your review · 5/5" })).toBeVisible();
    expect(writes).toEqual(["PATCH"]);
  });
}

test("Ukrainian film actions and long list names fit the tablet and desktop panels", async ({ page, baseURL }) => {
  await installFixture(page);
  await page.route(url => appApiPath(url.pathname) === "/api/lists/my", route =>
    route.fulfill({ json: [{ id: 21, name: "Улюблені фільми на вихідні з друзями та родиною" }] }));
  await page.goto(new URL("uk/films/35/", `${baseURL!.replace(/\/$/, "")}/`).href);
  const toggle = page.locator('[aria-controls="desktop-movie-list-picker"]');
  const panel = toggle.locator("..");
  const picker = panel.locator("#desktop-movie-list-picker");
  const select = picker.getByRole("combobox");
  const add = picker.getByRole("button", { name: "Додати", exact: true });
  for (const width of [768, 810, 980, 1100, 1101, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(toggle).toBeVisible();
    const clipped = await panel.locator("button[aria-pressed]").evaluateAll(buttons =>
      buttons.filter(b => b.scrollWidth > b.clientWidth).map(b => b.textContent));
    expect.soft(clipped, `Action labels at ${width}px`).toEqual([]);
    await toggle.press("Enter");
    await select.selectOption("21");
    await expect(add).toBeEnabled();
    const bounds = (await panel.boundingBox())!;
    for (const control of [select, add]) {
      const box = (await control.boundingBox())!;
      expect.soft(box.x + box.width, `List control at ${width}px`).toBeLessThanOrEqual(bounds.x + bounds.width);
    }
    expect.soft((await select.boundingBox())!.width).toBeGreaterThanOrEqual(180);
    await toggle.press("Enter");
    await expect(picker).toBeHidden();
  }
});

for (const [width, height] of [[320, 568], [393, 852], [667, 320], [1440, 900]]) {
  test(`adding a film keeps feedback and selection with the list picker at ${width}px`, async ({ page }) => {
    await installFixture(page);
    const writes: number[] = [];
    let release = () => {};
    const delayed = new Promise<void>(resolve => { release = resolve; });
    await page.route(url => appApiPath(url.pathname) === "/api/lists/my", route => route.fulfill({ json: [
      { id: 21, name: "Weekend picks for a long evening with family and friends" }, { id: 22, name: "Science fiction" },
    ] }));
    await page.route(url => /^\/api\/lists\/\d+\/movies$/.test(appApiPath(url.pathname)), async route => {
      writes.push(Number(appApiPath(new URL(route.request().url()).pathname).split("/")[3]));
      expect(route.request().postDataJSON()).toEqual({ movieId: 35 });
      if (writes.length === 1) {
        await delayed;
        return route.fulfill({ status: 503, json: {} });
      }
      return route.fulfill({ status: 204 });
    });

    await page.setViewportSize({ width, height });
    await page.goto("/en/films/35");
    const mobile = width < 768;
    if (mobile) await page.getByRole("button", { name: "My actions", exact: true }).click();
    const surface = mobile ? page.getByRole("dialog", { name: "Dune" }) : page.getByRole("region", { name: "My actions" });
    await surface.getByRole("button", { name: "Add to lists", exact: true }).click();
    const picker = surface.locator(mobile ? "#mobile-movie-list-picker" : "#desktop-movie-list-picker");
    const selection = picker.getByRole("combobox");
    const add = picker.getByRole("button", { name: "Add", exact: true });
    const error = picker.getByRole("alert").filter({ hasText: "Could not add the film to the list." });
    const receipt = picker.getByRole("status").filter({ hasText: "Film added to the list." });

    await selection.selectOption("21");
    await add.focus();
    await add.press("Enter");
    try {
      await expect.poll(() => writes).toEqual([21]);
      await expect(selection).toBeDisabled();
      await page.keyboard.press("Enter");
    } finally {
      release();
    }

    await expect(error).toBeVisible();
    if (mobile) {
      await expect(surface.getByRole("heading", { name: "Dune" })).toBeInViewport({ ratio: 0.99 });
      await expect(error).toBeInViewport({ ratio: 0.99 });
      await expect(add).toBeInViewport({ ratio: 0.99 });
    }
    await expect(selection).toHaveValue("21");
    await expect(add).toBeFocused();
    await add.press("Enter");
    await expect(receipt).toBeVisible();
    if (mobile) await expect(receipt).toBeInViewport({ ratio: 0.99 });
    await expect(error).toHaveCount(0);

    await selection.selectOption("22");
    await expect(receipt).toHaveCount(0);
    await add.click();
    await expect(receipt).toBeVisible();
    expect(writes).toEqual([21, 21, 22]);
  });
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

test("saved and deleted ratings stay visible when the film details cannot refresh", async ({ page }) => {
  await installFixture(page);
  const writes: string[] = [];
  let recoverDetails = false;
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/details", route =>
    writes.length > 0 && !recoverDetails
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: film }));
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/rating", route => {
    writes.push(route.request().method());
    return route.fulfill({ status: 204 });
  });
  const otherReview = { id: 45, userId: 46, username: "other-reader", content: "An existing public review.", rating: 4, createdAt: "2026-10-22T00:00:00Z" };
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/reviews", route =>
    writes.length > 0
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: { ...emptyPage, content: [otherReview], totalPages: 1, totalElements: 1 } }));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/films/35");
  const main = page.getByRole("main");
  const heading = main.getByRole("heading", { name: "Dune", level: 1 });
  const rating = main.getByRole("button", { name: /rate as 4/i });
  const failedRefresh = main.getByRole("alert").filter({ hasText: "Could not refresh film details." });
  const existingReview = main.getByText(otherReview.content, { exact: true });
  await expect(existingReview).toBeVisible();
  await rating.click();
  await expect(heading).toBeVisible();
  await expect(rating).toHaveAttribute("aria-pressed", "true");
  await expect(failedRefresh).toBeVisible();
  await expect(existingReview).toBeVisible();

  const adjacentRating = main.getByRole("button", { name: "Rate as 3", exact: true });
  await adjacentRating.hover();
  await adjacentRating.evaluate(async element => {
    await Promise.all(element.getAnimations().map(animation => animation.finished));
  });
  await expect(adjacentRating).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(adjacentRating).toHaveAttribute("aria-pressed", "false");
  await expect(rating).toHaveCSS("background-color", "rgb(242, 199, 119)");

  const removeRating = main.getByRole("button", { name: "Delete rating", exact: true });
  const lists = main.getByRole("button", { name: "Add to lists", exact: true });
  const review = main.getByRole("button", { name: "Review", exact: true });
  for (const width of [1440, 1101, 1907]) {
    await page.setViewportSize({ width, height: 900 });
    const [removeBox, listsBox, reviewBox] = await Promise.all(
      [removeRating, lists, review].map(button => button.boundingBox()),
    );
    expect(listsBox!.y - removeBox!.y - removeBox!.height, `Delete rating clearance at ${width}px`).toBeGreaterThanOrEqual(8);
    expect(reviewBox!.y - listsBox!.y - listsBox!.height, `List button clearance at ${width}px`).toBeGreaterThanOrEqual(8);
  }
  await removeRating.click();
  await expect(rating).toHaveAttribute("aria-pressed", "false");
  await expect(failedRefresh).toBeVisible();
  await expect(existingReview).toBeVisible();

  recoverDetails = true;
  await failedRefresh.getByRole("button", { name: "Retry" }).click();
  await expect(failedRefresh).toHaveCount(0);
  await expect(heading).toBeFocused();
  expect(writes).toEqual(["PUT", "DELETE"]);
});

test("confirmed review changes survive failed refreshes", async ({ page }) => {
  await installFixture(page);
  const writes: string[] = [];
  const submittedReview = { id: 80, userId: 7, username: "film-reader", createdAt: "2026-10-25T00:00:00Z", rating: 4, content: "Published despite a failed refresh." };
  const existingReview = { ...submittedReview, id: 81, userId: 8, username: "other-reader", content: "A previously loaded public review." };
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/details", route =>
    writes.length > 0 ? route.fulfill({ status: 503 }) : route.fulfill({ json: film }));
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/reviews/me", route =>
    route.fulfill({ status: writes.length > 0 ? 503 : 204 }));
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/reviews", route => {
    if (route.request().method() === "POST") {
      writes.push("POST");
      return route.fulfill({ json: submittedReview });
    }
    return writes.length > 0
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: { ...emptyPage, content: [existingReview], totalPages: 1, totalElements: 1 } });
  });
  const editedContent = "Edited despite a failed refresh.";
  await page.route(url => appApiPath(url.pathname) === "/api/reviews/80", route => {
    const method = route.request().method();
    writes.push(method);
    if (method === "DELETE" && writes.filter(write => write === "DELETE").length === 1) return route.fulfill({ status: 503 });
    return method === "PATCH"
      ? route.fulfill({ json: { ...submittedReview, content: editedContent } })
      : route.fulfill({ status: 204 });
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/films/35");
  const main = page.getByRole("main");
  const heading = main.getByRole("heading", { name: "Dune", level: 1 });
  const textarea = main.getByRole("textbox", { name: "Your review" });
  await expect(main.getByText(existingReview.content, { exact: true })).toBeVisible();
  await main.getByRole("button", { name: "Review", exact: true }).click();
  await textarea.fill(submittedReview.content);
  await main.getByRole("combobox", { name: "Your rating" }).selectOption("4");
  await main.getByRole("button", { name: "Publish review" }).press("Enter");
  await expect(main.getByRole("link", { name: submittedReview.content })).toBeVisible();
  const savedReview = main.getByRole("heading", { name: "Your review · 4/5", exact: true });
  await expect(savedReview).toBeFocused();
  await expect(savedReview).toBeInViewport({ ratio: 1 });
  await expect(main.getByText(existingReview.content, { exact: true })).toBeVisible();

  await main.getByRole("button", { name: "Edit", exact: true }).click();
  await textarea.fill(editedContent);
  await main.getByRole("button", { name: "Save review", exact: true }).press("Enter");
  await expect(main.getByRole("link", { name: editedContent })).toBeVisible();
  await expect(savedReview).toBeFocused();

  await page.setViewportSize({ width: 393, height: 852 });
  const remove = main.getByRole("button", { name: "Delete review", exact: true });
  const dialog = page.getByRole("alertdialog", { name: "Delete review" });
  const confirm = dialog.getByRole("button", { name: "Delete review" });
  const reviews = main.locator('section[aria-labelledby="reviews-title"]');
  await remove.press("Enter");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();
  expect(writes).toEqual(["POST", "PATCH"]);
  await page.keyboard.press("Enter");
  await confirm.press("Enter");
  const deleteError = reviews.getByRole("alert").filter({ hasText: "Could not delete the review." });
  await expect(deleteError).toBeVisible();
  await expect(remove).toBeFocused();
  await expect(remove).toHaveAccessibleDescription("Could not delete the review.");
  await expect(deleteError).toBeInViewport({ ratio: 1 });
  await expect(main.getByRole("link", { name: editedContent })).toBeVisible();

  await page.keyboard.press("Enter");
  await confirm.press("Enter");
  await expect(reviews.getByRole("status").filter({ hasText: "Review deleted." })).toBeInViewport();
  await expect(reviews.getByRole("heading", { name: "Recent reviews", exact: true })).toBeFocused();
  await expect(main.getByRole("link", { name: editedContent })).toHaveCount(0);
  await expect(heading).toBeVisible();
  await expect(main.getByText(existingReview.content, { exact: true })).toBeVisible();
  await main.getByRole("button", { name: "My actions", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Rate as 4", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(writes).toEqual(["POST", "PATCH", "DELETE", "DELETE"]);
});

test("a failed review publication keeps the draft ready for keyboard retry", async ({ page }) => {
  await installFixture(page);
  const draft = "A review worth retrying.";
  const submissions: unknown[] = [];
  let release!: () => void;
  const firstResponse = new Promise<void>(resolve => { release = resolve; });
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/reviews", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: emptyPage });
    submissions.push(route.request().postDataJSON());
    if (submissions.length === 1) {
      await firstResponse;
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({ json: {
      id: 80, userId: 7, username: "film-reader", createdAt: "2026-10-25T00:00:00Z", rating: 4, content: draft, publicationPending: true,
    } });
  });

  try {
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto("/en/films/35");
    await page.getByRole("button", { name: "My actions", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Review", exact: true }).click();
    const composer = page.locator("#review-content");
    const rating = page.getByRole("combobox", { name: "Your rating" });
    const publish = page.getByRole("button", { name: "Publish review", exact: true });
    await composer.fill(draft);
    await rating.selectOption("4");
    await publish.press("Enter");
    await expect.poll(() => submissions.length).toBe(1);
    const saving = page.getByRole("button", { name: "Saving…", exact: true });
    await expect(saving).toHaveAttribute("aria-disabled", "true");
    await expect(saving).toBeFocused();
    await page.keyboard.press("Enter");
    release();

    const error = page.getByRole("alert").filter({ hasText: "Could not publish the review. Try again." });
    await expect(error).toBeVisible();
    await expect(composer).toHaveValue(draft);
    await expect(rating).toHaveValue("4");
    expect(submissions).toHaveLength(1);
    await expect(publish).toBeFocused();
    await expect(publish).toHaveAccessibleDescription("Could not publish the review. Try again.");
    await expect(publish).toBeInViewport({ ratio: 1 });
    await expect(error).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    await expect(page.getByRole("link", { name: draft, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your review · 4/5", exact: true })).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: "Awaiting administrator approval" })).toBeVisible();
    await expect(page.getByText("Review published.", { exact: true })).toHaveCount(0);
    expect(submissions).toEqual([
      expect.objectContaining({ content: draft, rating: 4 }),
      expect.objectContaining({ content: draft, rating: 4 }),
    ]);
  } finally { release(); }
});

test("the Ukrainian watched-date editor leaves space for the Like label", async ({ page, baseURL }) => {
  await installFixture(page, true);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(new URL("uk/films/35/", `${baseURL!.replace(/\/$/, "")}/`).href);
  await page.getByRole("button", { name: "Мої дії", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /^Змінити дату перегляду:/ }).click();
  const label = dialog.getByText("Вподобати", { exact: true });
  const lastStar = dialog.getByRole("button", { name: "Оцінити на 5" });
  await expect(label).toBeVisible();
  for (const width of [320, 361, 393]) {
    await page.setViewportSize({ width, height: 568 });
    const star = (await lastStar.boundingBox())!;
    const like = (await label.boundingBox())!;
    expect(star.x + star.width).toBeLessThanOrEqual(like.x);
    expect(like.x + like.width).toBeLessThanOrEqual(width - 16);
  }
});

test("the watched-date editor keeps its controls usable in a small viewport", async ({ page, baseURL }) => {
  const api = await installFixture(page, true);
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/watched-date", route =>
    route.request().method() === "GET" ? route.fulfill({ json: { watchedOn: "2021-10-22" } }) : route.fallback());
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(new URL("en/films/35/", `${baseURL!.replace(/\/$/, "")}/`).href);
  const openActions = page.getByRole("button", { name: "My actions", exact: true });
  await openActions.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Dune" });
  await dialog.getByRole("button", { name: /^Change watched date:/ }).press("Enter");
  await expect(dialog.getByRole("heading", { name: "Dune", exact: true })).toBeFocused();
  const date = dialog.getByLabel("Date", { exact: true });
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeEnabled();
  await page.keyboard.press("Shift+Tab");
  await expect(save).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(date).toBeFocused();
  const rating = dialog.getByRole("button", { name: "Rate as 5" });
  const like = dialog.getByRole("button", { name: "Like Dune", exact: true });
  await expect(date).toHaveValue("2021-10-22");

  for (const height of [568, 242]) {
    await page.setViewportSize({ width: 320, height });
    const horizontalOverflow = await dialog.locator('[class*="dateEditorContent"]').evaluate(element =>
      element.scrollWidth - element.clientWidth);
    expect.soft(horizontalOverflow, `Date editor content at 320×${height}`).toBeLessThanOrEqual(1);
    for (const control of [rating, like, date, save]) {
      await control.scrollIntoViewIfNeeded();
      await expect(control, `Control at 320×${height}`).toBeInViewport({ ratio: 1 });
      await control.click({ trial: true, timeout: 5000 });
    }
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 320);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(openActions).toBeFocused();
  expect(api.dateWrites).toEqual([]);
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

test("rotating a phone keeps the watched date draft usable and restores desktop focus", async ({ page, baseURL }) => {
  await installFixture(page, true);
  await page.route(url => appApiPath(url.pathname) === "/api/movies/35/watched-date", route =>
    route.fulfill({ json: { watchedOn: "2021-10-20" } }));
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto(new URL("en/films/35/", `${baseURL!.replace(/\/$/, "")}/`).href);
  await page.getByRole("button", { name: "My actions", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Change watched date: 20 October 2021" }).click();
  const date = dialog.getByLabel("Date", { exact: true });
  await date.fill("2021-10-22");
  await page.setViewportSize({ width: 852, height: 393 });
  await expect(date).toHaveValue("2021-10-22");
  await expect.soft(dialog.getByRole("heading", { name: "Dune" })).toBeInViewport({ ratio: 0.99 });
  await dialog.getByRole("button", { name: "Rate as 5" }).click({ trial: true, timeout: 3000 });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("region", { name: "My actions" })).toBeFocused();
});

test("the list picker closes when navigating to another film", async ({ page, baseURL }) => {
  await installFixture(page);
  await page.route(url => appApiPath(url.pathname) === "/api/movies/36/details", route =>
    route.fulfill({ json: { ...film, id: 36, title: "Arrival", similarMovies: [film] } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(new URL("en/films/36/", `${baseURL!.replace(/\/$/, "")}/`).href);
  const toggle = page.locator('[aria-controls="desktop-movie-list-picker"]');
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("link", { name: "Dune", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dune", level: 1 })).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

for (const success of [true, false]) {
  test(`a delayed watched date ${success ? "save" : "failure"} leaves the reopened editor intact`, async ({ page, baseURL }) => {
    await installFixture(page, true);
    let release = () => {};
    const pending = new Promise<void>(resolve => { release = resolve; });
    let writes = 0;
    let watchedOn = "2021-10-20";
    await page.route(url => appApiPath(url.pathname) === "/api/movies/35/watched-date", async route => {
      if (route.request().method() === "GET") return route.fulfill({ json: { watchedOn } });
      writes++;
      await pending;
      if (!success) return route.fulfill({ status: 503, json: {} });
      watchedOn = route.request().postDataJSON().watchedOn;
      return route.fulfill({ status: 204 });
    });
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto(new URL("en/films/35/", `${baseURL!.replace(/\/$/, "")}/`).href);
    const dialog = page.getByRole("dialog", { name: "Dune" });
    const date = dialog.getByLabel("Date", { exact: true });
    const openEditor = async () => {
      await page.getByRole("button", { name: "My actions", exact: true }).click();
      await dialog.getByRole("button", { name: "Change watched date: 20 October 2021" }).click();
    };
    try {
      await openEditor();
      await date.fill("2021-10-22");
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
      await expect.poll(() => writes).toBe(1);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await openEditor();
    } finally {
      release();
    }
    await expect(date).toBeEnabled();
    await expect(date).toHaveValue(success ? "2021-10-22" : "2021-10-20");
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    expect(writes).toBe(1);
  });
}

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
  const listToggle = page.locator('[aria-controls="desktop-movie-list-picker"]');
  await listToggle.click();
  await expect(listToggle).toHaveAttribute("aria-expanded", "true");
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
  await expect(listToggle).toHaveAttribute("aria-expanded", "false");
  expect(deletions).toEqual([]);

  await deleteReview.click();
  await confirmation.getByRole("button", { name: "Delete review", exact: true }).click();
  await expect.poll(() => deletions).toEqual([scope === "accounts" ? "/api/reviews/706" : "/api/reviews/807"]);
  await expect(deleteReview).toHaveCount(0);
});

import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { installHostedAuthFixture, signInHostedFixture } from "./fixtures/hosted-auth";

const film = {
  id: 35, title: "Dune", releaseDate: "2021-10-22", durationMinutes: 155,
  photoUrl: null, backdropUrl: null, trailerUrl: null, genres: [], actors: [],
  directors: [], producers: [], externalRatings: [], similarMovies: [],
};
const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 12 };

test("the desktop guest review like link exposes its visible count", async ({ page }) => {
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/api/users/me") return route.fulfill({ status: 401 });
    if (pathname === "/api/reviews/72") return route.fulfill({ json: {
      id: 72, content: "Review fixture", rating: 4, createdAt: "2026-10-18T12:30:00Z",
      movie: film, author: { id: 82, username: "writer-72", displayName: "Film Writer" },
      likes: 500, likedBy: [],
    } });
    return route.fulfill({ json: emptyPage });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/reviews/72");
  await expect(page.getByRole("link", { name: "Sign in to like, 500", exact: true })).toContainText("500");
  const accessibility = await new AxeBuilder({ page }).include("main").withRules(["label-content-name-mismatch"]).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("the mobile language link keeps the film and sign-in return in the selected language", async ({ context, page }) => {
  await installHostedAuthFixture(context);
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname === "/api/users/me") return request.headers().authorization
      ? route.fulfill({ json: { id: 7, username: "test-reader", role: "USER" } })
      : route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/movies/35/details") return route.fulfill({ json: film });
    if (pathname === "/api/site/config") return route.fulfill({ json: { defaultLocale: "uk", journalEnabled: true } });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: emptyPage });
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/uk/home");
  await expect(page.getByRole("link", { name: "English", exact: true })).toBeVisible();
  await page.goto("/uk/films/35?reviewView=all#reviews-title");
  const english = page.getByRole("link", { name: "English", exact: true });
  await expect(english).toHaveAttribute("href", "/en/films/35?reviewView=all#reviews-title");
  expect((await english.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await english.click();
  await expect(page).toHaveURL("/en/films/35?reviewView=all#reviews-title");
  await page.getByRole("link", { name: /^Log in to rate or write a review/i }).click();
  await expect(page).toHaveURL("/en/login");
  await expect(page.getByRole("heading", { name: "Welcome back", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Українська", exact: true }).click();
  await expect(page).toHaveURL("/uk/login");
  await page.getByLabel("Електронна пошта", { exact: true }).fill("fixture@example.invalid");
  await page.getByLabel("Пароль", { exact: true }).fill("fixture-password-only");
  await page.getByRole("button", { name: "Увійти", exact: true }).click();
  await expect(page).toHaveURL("/uk/films/35?reviewView=all#reviews-title");
  await expect(page.locator("#reviews-title")).toBeFocused();
});

test("returning from a film review restores the review page and expanded cards", async ({ page }) => {
  let reviewUnavailable = false;
  const reviews = [70, 71, 72].map(id => ({
    id, userId: id + 10, username: `writer-${id}`, content: `Review ${id}`,
    rating: 4, createdAt: "2026-10-18T12:30:00Z",
  }));
  await page.setViewportSize({ width: 393, height: 900 });
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === "/api/movies/35/details") return route.fulfill({ json: film });
    if (url.pathname === "/api/movies/35/reviews") {
      const number = Number(url.searchParams.get("page") ?? 0);
      return route.fulfill({ json: { ...emptyPage, number, totalPages: 2, totalElements: 4, content: number === 1 ? reviews : [{ ...reviews[0], id: 69, username: "first-page-writer" }] } });
    }
    if (url.pathname === "/api/reviews/72") return reviewUnavailable ? route.fulfill({ status: 404 }) : route.fulfill({ json: {
      ...reviews[2], movie: film, author: { id: 82, username: "writer-72", displayName: "Film Writer" }, likes: 0, likedBy: [],
    } });
    if (url.pathname.endsWith("/likes")) return route.fulfill({ json: 0 });
    return route.fulfill({ json: emptyPage });
  });

  await page.goto("/en/films/35");
  await page.getByRole("button", { name: "All reviews" }).click();
  await page.getByRole("navigation", { name: "Review pages" }).getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "All reviews" }).click();
  const review = page.getByRole("link", { name: "writer-72", exact: true });
  await review.click();
  await expect(page.locator("#review-title")).toBeVisible();
  await page.goBack();
  await expect(review).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Review pages" })).toContainText("Page 2 of 2");

  await review.click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("link", { name: "Back to film", exact: true }).click();
  await page.setViewportSize({ width: 393, height: 900 });
  await expect(review).toBeVisible();
  await expect(page).toHaveURL("/en/films/35?reviewPage=2&reviewView=all#reviews-title");
  await expect(page.locator("#reviews-title")).toBeFocused();

  reviewUnavailable = true;
  await review.click();
  await expect(page.getByRole("heading", { name: "Review unavailable" })).toBeVisible();
  await page.getByRole("link", { name: "Back to film", exact: true }).click();
  await expect(review).toBeVisible();
  await expect(page).toHaveURL("/en/films/35?reviewPage=2&reviewView=all#reviews-title");
});

for (const { entry, destination, linkName, width } of [
  { entry: "/en/films/35", destination: "/en/films/35#reviews-title", linkName: /^Log in to rate or write a review/i, width: 1440 },
  { entry: "/en/films/35", destination: "/en/films/35#reviews-title", linkName: /^Log in to rate or write a review/i, width: 393 },
  { entry: "/en/reviews/72", destination: "/en/reviews/72", linkName: /^Sign in to like/i, width: 1440 },
  { entry: "/en/reviews/72", destination: "/en/reviews/72", linkName: /^Sign in to like/i, width: 393 },
  { entry: "/en/reviews/72?from=reviews&sort=recent&page=2", destination: "/en/reviews/72?from=reviews&sort=recent&page=2", linkName: /^Sign in to like/i, width: 393 },
  { entry: "/en/reviews/72?from=reviews&sort=recent&page=2", destination: "/en/reviews/72?from=reviews&sort=recent&page=2#review-comments-72", linkName: /^Log in to leave a comment/i, width: 393 },
  { entry: "/en/reviews/72?from=notifications&page=2", destination: "/en/reviews/72?from=notifications&page=2", linkName: /^Sign in to like/i, width: 393 },
]) {
  const fromComments = destination.includes("#review-comments-");
  test(`signing in from ${entry}${fromComments ? " comments" : ""} returns to the same content at ${width}px`, async ({ context, page }) => {
    await page.setViewportSize({ width, height: 900 });
    await installHostedAuthFixture(context);
    await page.route(url => url.pathname.startsWith("/api/"), route => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      if (pathname === "/api/users/me") return request.headers().authorization
        ? route.fulfill({ json: { id: 7, username: "test-reader", role: "USER" } })
        : route.fulfill({ status: 401, json: {} });
      if (pathname === "/api/site/config") return route.fulfill({ json: { siteName: "REWIND", defaultLocale: "en", journalEnabled: true } });
      if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
      if (pathname === "/api/movies/35/details") return route.fulfill({ json: film });
      if (pathname === "/api/reviews/72") return route.fulfill({ json: {
        id: 72, movie: film, author: { id: 8, username: "writer", displayName: "Film Writer" },
        content: "A film worth revisiting.", rating: 4, createdAt: "2026-10-18T12:30:00Z",
        likes: 0, likedBy: [],
      } });
      if (pathname === "/api/reviews/72/like-status") return route.fulfill({ json: { liked: false, likes: 0 } });
      if (request.method() !== "GET") throw new Error(`Unexpected write to ${pathname}`);
      return route.fulfill({ json: emptyPage });
    });

    await page.goto(entry);
    if (fromComments) await page.getByRole("button", { name: "Show comments", exact: true }).click();
    await page.getByRole("main").getByRole("link", { name: linkName }).click();
    await expect(page).toHaveURL("/en/login");
    await page.getByLabel("Email", { exact: true }).fill("fixture@example.invalid");
    await page.getByLabel("Password", { exact: true }).fill("fixture-password-only");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(destination);
    await expect(page.getByRole("heading", { name: "Dune", exact: true }).first()).toBeVisible();
    if (entry.includes("from=reviews")) await expect(page.getByRole("link", { name: "Back to reviews" })).toHaveAttribute("href", "/en/reviews?sort=recent&page=2");
    if (entry.includes("from=notifications")) await expect(page.getByRole("link", { name: "Back to notifications" })).toHaveAttribute("href", "/en/notifications?page=2");
    if (destination.endsWith("#reviews-title")) await expect(page.locator("#reviews-title")).toBeFocused();
    else if (fromComments) {
      const thread = page.getByRole("region", { name: "Comments", exact: true });
      await expect(thread.getByLabel("Your comment")).toBeEnabled();
      await expect(thread.locator("[data-comments-panel]")).toBeFocused();
    } else if (width < 768) {
      await page.getByRole("button", { name: "More options", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    } else await expect(page.getByRole("button", { name: /^Like\b/i })).toBeVisible();
  });
}

test("review reaction is refreshed for the next account while a previous like is pending", async ({ context, page }) => {
  await installHostedAuthFixture(context);
  let releaseLike!: () => void;
  const gate = new Promise<void>(resolve => { releaseLike = resolve; });
  const writes: number[] = [];
  const statusReaders: number[] = [];
  await context.route(url => url.pathname.startsWith("/api/"), async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const id = request.headers().authorization?.endsWith("6") ? 6 : 7;
    if (pathname === "/api/users/me") return route.fulfill({ json: { id, username: `reader-${id}`, role: "USER" } });
    if (pathname === "/api/reviews/72") return route.fulfill({ json: {
      id: 72, movie: film, author: { id: 9, username: "writer", displayName: "Film Writer", avatarUrl: null },
      content: "A film worth revisiting.", rating: 4, createdAt: "2026-10-18T12:30:00Z", likes: 1,
      likedBy: [{ id: 6, username: "reader-6", displayName: null, avatarUrl: null }],
    } });
    if (pathname === "/api/reviews/72/like-status") {
      statusReaders.push(id);
      return route.fulfill({ json: { liked: id === 6, likes: 1 } });
    }
    if (pathname === "/api/reviews/72/likes") {
      writes.push(id);
      await gate;
      return route.fulfill({ status: 204 });
    }
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: emptyPage });
  });

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInHostedFixture(page, "en");
    await page.goto("/en/reviews/72");
    await page.getByRole("button", { name: "Like, 1", exact: true }).click();
    await expect.poll(() => writes).toEqual([7]);

    const other = await context.newPage();
    const initialProfile = other.waitForResponse(response => response.url().endsWith("/api/users/me") && response.request().headers().authorization?.endsWith("7") === true);
    await other.goto("/en/email-action/#rewind_action=signup&type=email&token_hash=fixture-next-account");
    await (await initialProfile).finished();
    await other.getByRole("button", { name: "Confirm email", exact: true }).click();
    await expect(other).toHaveURL(/\/en\/films\/?$/);
    await expect.poll(() => statusReaders).toContain(6);
    const unlike = page.getByRole("button", { name: "Unlike, 1", exact: true });
    await expect(unlike).toBeEnabled();
    await expect(unlike).toHaveAttribute("aria-pressed", "true");

    const oldResponse = page.waitForResponse(response => response.url().endsWith("/api/reviews/72/likes"));
    releaseLike();
    await (await oldResponse).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(unlike).toBeEnabled();
    await expect(page.getByRole("link", { name: "reader-7", exact: true })).toHaveCount(0);
  } finally {
    releaseLike();
  }
});

import { expect, test } from "@playwright/test";
import { installHostedAuthFixture } from "./fixtures/hosted-auth";

const film = {
  id: 35, title: "Dune", releaseDate: "2021-10-22", durationMinutes: 155,
  photoUrl: null, backdropUrl: null, trailerUrl: null, genres: [], actors: [],
  directors: [], producers: [], externalRatings: [], similarMovies: [],
};
const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 12 };

for (const { entry, destination, linkName, width } of [
  { entry: "/en/films/35", destination: "/en/films/35#reviews-title", linkName: /^Log in to rate or write a review/i, width: 1440 },
  { entry: "/en/films/35", destination: "/en/films/35#reviews-title", linkName: /^Log in to rate or write a review/i, width: 393 },
  { entry: "/en/reviews/72", destination: "/en/reviews/72", linkName: /^Sign in to like/i, width: 1440 },
  { entry: "/en/reviews/72", destination: "/en/reviews/72", linkName: /^Sign in to like/i, width: 393 },
]) {
  test(`signing in from ${entry} returns to the same content at ${width}px`, async ({ context, page }) => {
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
    await page.getByRole("main").getByRole("link", { name: linkName }).click();
    await expect(page).toHaveURL("/en/login");
    await page.getByLabel("Email", { exact: true }).fill("fixture@example.invalid");
    await page.getByLabel("Password", { exact: true }).fill("fixture-password-only");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(destination);
    await expect(page.getByRole("heading", { name: "Dune", exact: true }).first()).toBeVisible();
    if (destination.endsWith("#reviews-title")) await expect(page.locator("#reviews-title")).toBeFocused();
    else if (width < 768) {
      await page.getByRole("button", { name: "More options", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    } else await expect(page.getByRole("button", { name: /^Like\b/i })).toBeVisible();
  });
}

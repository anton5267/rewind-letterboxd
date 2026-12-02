import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

test("film discovery serves responsive TMDB poster sizes", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 823 });
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "responsive-posters" } }));
  await page.route("**/api/auth/refresh", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/*/unread-count", route => route.fulfill({ json: { count: 0 } }));
  await page.route("**/api/genres", route => route.fulfill({ json: [] }));
  await page.route("**/api/movies/search**", route => route.fulfill({ json: {
    content: [{
      id: 987001,
      title: "Responsive Poster Fixture",
      releaseDate: "2025-01-01",
      rating: 7.5,
      photoUrl: "https://image.tmdb.org/t/p/w500/responsive-fixture.jpg",
    }],
    number: 0,
    size: 36,
    totalPages: 1,
    totalElements: 1,
  } }));
  await page.route("**/api/reviews/recent**", route => route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } }));
  await page.route("**/api/reviews/popular**", route => route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } }));
  await page.route("**/api/lists/public/team**", route => route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } }));
  await page.route("https://image.tmdb.org/**", async route => route.fulfill({
    status: 200,
    contentType: "image/png",
    body: await readFile(resolve(process.cwd(), "tests/e2e/fixtures/review-dune-figma/poster.png")),
  }));

  await page.goto("/en/films");
  const poster = page.locator("main article img").first();
  await expect(poster).toBeVisible();
  await expect(poster).toHaveAttribute("srcset", /\/w185\/responsive-fixture\.jpg 185w, .*\/w342\/responsive-fixture\.jpg 342w, .*\/w500\/responsive-fixture\.jpg 500w/);
  await expect(poster).toHaveAttribute("sizes", "(min-width: 1400px) 174px, (min-width: 768px) 21vw, 79px");
});

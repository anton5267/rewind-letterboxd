import { expect, test } from "@playwright/test";

test("TMDB discovery keeps REWIND page numbers shareable through the 1,250-page limit", async ({ page }) => {
  const requestedPages: number[] = [];
  let releasePageFour!: () => void;
  const pageFour = new Promise<void>(resolve => { releasePageFour = resolve; });
  await page.route("**/api/users/me", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "tmdb-page-window" } }));
  await page.route("**/api/auth/refresh", route => route.fulfill({ status: 401, json: { message: "Unauthenticated" } }));
  await page.route("**/api/*/unread-count", route => route.fulfill({ json: { count: 0 } }));
  await page.route("**/api/genres", route => route.fulfill({ json: [] }));
  await page.route("**/api/movies/search**", route => route.fulfill({ json: { content: [], number: 0, size: 36, totalPages: 0, totalElements: 0 } }));
  await page.route("**/api/reviews/recent**", route => route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } }));
  await page.route("**/api/reviews/popular**", route => route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } }));
  await page.route("**/api/lists/public/team**", route => route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } }));
  await page.route("**/api/tmdb/movies/discover**", async route => {
    const requested = Number(new URL(route.request().url()).searchParams.get("page"));
    requestedPages.push(requested);
    if (requested === 1249 && requestedPages.filter(page => page === 1249).length === 1) {
      return route.fulfill({ status: 503, json: {} });
    }
    if (requested === 4) await pageFour;
    return route.fulfill({ json: {
      content: [{ tmdbId: 101, title: `TMDB page ${requested}`, releaseDate: "2025-01-01", posterUrl: null, overview: "Fixture" }],
      page: requested,
      totalPages: 1250,
      totalResults: 10000,
    } });
  });
  await page.route("**/api/tmdb/movies/101?**", route => route.fulfill({ json: {
    tmdbId: 101, title: "Discovery preview", releaseDate: "2025-01-01",
    genres: [], cast: [], directors: [], producers: [],
  } }));

  await page.goto("/en/films?tmdbYear=2020&tmdbPage=3");
  await expect(page.getByRole("heading", { name: "TMDB page 3" })).toBeVisible();
  const next = page.locator("#tmdb-discovery-panel nav button").filter({ hasText: "Next" });
  await next.press("Enter");
  try {
    await expect(page).toHaveURL(/tmdbPage=4/);
    await expect(next).toBeFocused();
    await expect(next).toBeDisabled();
    await next.press("Enter");
    await expect(page).toHaveURL(/tmdbPage=4/);
  } finally {
    releasePageFour();
  }
  await expect(page.getByRole("heading", { name: "TMDB page 4" })).toBeVisible();
  await expect(next).toBeFocused();
  const poster = page.getByRole("link", { name: "TMDB page 4 · TMDB", exact: true });
  await poster.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Discovery preview" })).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: /back to film catalog/i }).click();
  await expect(page).toHaveURL("/en/films?tmdbYear=2020&tmdbPage=4");
  await expect(poster).toBeFocused();
  await expect(poster).toBeInViewport();

  await page.goto("about:blank");
  await page.goto("/en/films?tmdbYear=2020&tmdbPage=4#tmdb-discovery-panel");
  const title = page.getByRole("heading", { name: "TMDB page 4", exact: true }).getByRole("link");
  await title.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Discovery preview" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("/en/films?tmdbYear=2020&tmdbPage=4#tmdb-discovery-panel");
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();

  await page.goto("/en/films?tmdbPage=1250");
  await expect(page.getByRole("heading", { name: "TMDB page 1250" })).toBeVisible();
  await expect(page.locator("#tmdb-discovery-panel nav button").filter({ hasText: "Next" })).toBeDisabled();
  expect(requestedPages).toContain(1250);

  const discovery = page.locator("#tmdb-discovery-panel");
  await discovery.getByRole("button", { name: "Previous", exact: true }).press("Enter");
  await discovery.getByRole("button", { name: "Retry", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "TMDB page 1249" })).toBeVisible();
  await expect(discovery.locator("#tmdb-discover-title")).toBeFocused();
});

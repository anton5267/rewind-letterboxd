import { expect, test } from "@playwright/test";

const emptyResponse = {
  films: { content: [], number: 0, size: 6, totalElements: 0, totalPages: 0 },
  users: { content: [], totalElements: 0 },
  lists: { content: [], totalElements: 0 },
  tags: [],
  people: [],
  reviews: { content: [], totalElements: 0 },
  journal: { content: [], totalElements: 0 },
};

for (const scenario of [
  { locale: "uk", emptyHeading: "За вашим запитом нічого не знайдено", tmdbAction: "Шукати фільми в TMDB" },
  { locale: "en", emptyHeading: "There were no matches for your search term", tmdbAction: "Search movies on TMDB" },
]) {
  test(`an empty global movie search finds TMDB films directly (${scenario.locale})`, async ({ page }) => {
    await page.route(url => new URL(url).pathname.startsWith("/api/"), route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
      if (pathname === "/api/search/global") return route.fulfill({ json: emptyResponse });
      if (pathname === "/api/tmdb/movies/search") return route.fulfill({ json: {
        content: [{ tmdbId: 12345, title: "Dune from TMDB", releaseDate: "2021-10-22", posterUrl: null, overview: "A TMDB-only search result." }],
        page: 1,
        totalPages: 1,
        totalResults: 1,
      } });
      if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
      if (pathname === "/api/movies/search") return route.fulfill({ json: { content: [], number: 0, size: 12, totalPages: 0, totalElements: 0 } });
      if (pathname === "/api/genres") return route.fulfill({ json: [] });
      return route.fulfill({ json: [] });
    });

    await page.goto(`/${scenario.locale}/search?q=Dune`);
    const emptyState = page.locator('section[class*="noMatches"]');
    await expect(emptyState.getByRole("heading", { name: scenario.emptyHeading })).toBeVisible();
    const tmdbAction = emptyState.getByRole("link", { name: scenario.tmdbAction });
    await expect(tmdbAction).toHaveAttribute("href", `/${scenario.locale}/films?q=Dune`);
    await tmdbAction.click();

    await expect(page).toHaveURL(new RegExp(`/${scenario.locale}/films\\?q=Dune$`));
    await expect(page.getByRole("heading", { name: "Dune from TMDB" })).toBeVisible();
  });
}

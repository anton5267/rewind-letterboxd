import { expect, test } from "@playwright/test";
import { installHostedAuthFixture } from "./fixtures/hosted-auth";

test("signing in from a search result restores the query and category", async ({ context, page }) => {
  const searchPath = "/en/search?q=Fight+Club&tab=films";
  await page.setViewportSize({ width: 1440, height: 900 });
  await installHostedAuthFixture(context);
  await page.route("**/api/users/me", route => {
    if (!route.request().headers().authorization) return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: { id: 7, username: "test-reader", role: "USER" } });
  });
  await page.route("**/api/site/config", route => route.fulfill({ json: { siteName: "REWIND", defaultLocale: "en", journalEnabled: true } }));
  await page.route("**/api/*/unread-count", route => route.fulfill({ json: { count: 0 } }));
  const watchlistRequests: string[] = [];
  await page.route("**/api/movies/550/watchlist", route => {
    watchlistRequests.push(route.request().method());
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/search/global?**", route => route.fulfill({ json: {
    films: { content: [{ id: 550, title: "Fight Club", releaseDate: "1999-10-15", rating: 4, photoUrl: null }], totalElements: 1 },
    users: { content: [], totalElements: 0 },
    lists: { content: [], totalElements: 0 },
    reviews: { content: [], totalElements: 0 },
    journal: { content: [], totalElements: 0 },
    tags: [],
    people: [],
  } }));

  await page.goto(searchPath);
  const add = page.getByRole("button", { name: "Add Fight Club to Watchlist", exact: true });
  await add.click();
  await expect(page).toHaveURL(/\/en\/login$/);
  await page.getByLabel("Email", { exact: true }).fill("fixture@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("fixture-password-only");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(searchPath);
  await expect(page.getByRole("tab", { name: /^Films/, selected: true })).toBeVisible();
  await expect(add).toBeVisible();
  expect(watchlistRequests).toEqual([]);
  await add.click();
  await expect(page.getByRole("button", { name: "Fight Club added to Watchlist", exact: true })).toBeDisabled();
  expect(watchlistRequests).toEqual(["POST"]);
});

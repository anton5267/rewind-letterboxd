import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, signInHostedFixture } from "./fixtures/hosted-auth";

const searchPath = "/en/search?q=Fight+Club&tab=films";
const searchResults = {
  films: { content: [{ id: 550, title: "Fight Club", releaseDate: "1999-10-15", rating: 4, photoUrl: null }], totalElements: 1 },
  users: { content: [], totalElements: 0 },
  lists: { content: [], totalElements: 0 },
  reviews: { content: [], totalElements: 0 },
  journal: { content: [], totalElements: 0 },
  tags: [],
  people: [],
};

test("signing in from a search result restores the query and category", async ({ context, page }) => {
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
  await page.route("**/api/search/global?**", route => route.fulfill({ json: searchResults }));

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

for (const outcome of ["completed", "late success", "late error"] as const) {
  test(`another account can add the same film after a ${outcome} Watchlist action`, async ({ context, page }) => {
    await installHostedAuthFixture(context);
    const writes: string[] = [];
    let releaseOriginal!: () => void;
    let releaseCurrent!: () => void;
    const originalGate = new Promise<void>(resolve => { releaseOriginal = resolve; });
    const currentGate = new Promise<void>(resolve => { releaseCurrent = resolve; });
    const empty = { content: [], totalPages: 0, totalElements: 0, number: 0 };
    await context.route(url => url.pathname.startsWith("/api/"), async route => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      const token = request.headers().authorization;
      if (pathname === "/api/users/me") {
        const id = token?.endsWith("6") ? 6 : 7;
        return route.fulfill({ json: { id, username: `reader-${id}`, role: "USER" } });
      }
      if (pathname === "/api/search/global") return route.fulfill({ json: searchResults });
      if (pathname === "/api/movies/550/watchlist" && request.method() === "POST") {
        writes.push(token ?? "");
        if (token?.endsWith("7") && outcome !== "completed") {
          await originalGate;
          if (outcome === "late error") return route.fulfill({ status: 503, json: {} });
        }
        if (token?.endsWith("6")) await currentGate;
        return route.fulfill({ status: 204 });
      }
      if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
      return route.fulfill({ json: empty });
    });

    try {
      await page.setViewportSize({ width: outcome === "late error" ? 1101 : 1440, height: 900 });
      await signInHostedFixture(page, "en");
      await page.goto(searchPath);
      const add = page.getByRole("button", { name: "Add Fight Club to Watchlist", exact: true });
      const added = page.getByRole("button", { name: "Fight Club added to Watchlist", exact: true });
      const search = page.getByRole("main");
      const originalResponse = page.waitForResponse(response => response.url().includes("/api/movies/550/watchlist") && response.request().headers().authorization?.endsWith("7") === true);
      // The response can remain outstanding until cleanup if an assertion fails.
      void originalResponse.catch(() => {});
      await add.click();
      await expect.poll(() => writes).toEqual(["Bearer fixture-access-7"]);
      if (outcome === "completed") await expect(added).toBeDisabled();
      else await expect(add).toHaveAttribute("aria-busy", "true");

      const profile = page.waitForResponse(response => response.url().endsWith("/api/users/me") && response.request().headers().authorization?.endsWith("6") === true);
      void profile.catch(() => {});
      const other = await context.newPage();
      const initialProfile = other.waitForResponse(response => response.url().endsWith("/api/users/me") && response.request().headers().authorization?.endsWith("7") === true);
      await other.goto("/en/email-action/#rewind_action=signup&type=email&token_hash=fixture-next-account");
      await (await initialProfile).finished();
      await other.getByRole("button", { name: "Confirm email", exact: true }).click();
      await expect(other).toHaveURL(/\/en\/films\/?$/);
      expect((await (await profile).json()).id).toBe(6);
      await expect(page).toHaveURL(searchPath);
      await expect(add).toBeEnabled();
      await expect(added).toHaveCount(0);

      await add.click();
      await expect.poll(() => writes).toEqual(["Bearer fixture-access-7", "Bearer fixture-access-6"]);
      releaseOriginal();
      await (await originalResponse).finished();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await expect(add).toHaveAttribute("aria-busy", "true");
      await expect(added).toHaveCount(0);
      await expect(search.getByRole("alert")).toHaveCount(0);
      releaseCurrent();
      await expect(added).toBeDisabled();
    } finally {
      releaseOriginal();
      releaseCurrent();
    }
  });
}

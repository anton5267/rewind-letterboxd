import { expect, test } from "@playwright/test";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

test.beforeEach(async ({ page, baseURL }) => {
  await installHostedAuthFixture(page.context());
  await seedHostedAuthSession(page.context());
  await page.route(url => Boolean(appApiPath(url.pathname)), async route => {
    const pathname = appApiPath(new URL(route.request().url()).pathname);
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "share-fixture-csrf" } });
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 7, username: "share-reader", role: "USER" } });
    if (pathname === "/api/movies/35/details") return route.fulfill({ json: {
      id: 35, title: "Dune", imdbId: null, shortPlot: null, photoUrl: null, backdropUrl: null,
      releaseDate: "2021-10-22", durationMinutes: 155, ageRating: "12+", rating: 3.9, trailerUrl: null,
      genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [],
      myFlags: { watched: false, watchlist: false, favorites: false },
    } });
    if (pathname === "/api/movies/35/reviews") return route.fulfill({ json: {
      content: [], number: 0, size: 10, totalElements: 0, totalPages: 0,
    } });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ status: 200, json: { content: [], number: 0, size: 12, totalElements: 0, totalPages: 0 } });
  });

  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto(new URL("en/films/35/", `${baseURL!.replace(/\/$/, "")}/`).href);
  await expect(page.locator("#movie-title")).toBeVisible();
  await page.getByRole("button", { name: "My actions" }).click();
});

test("copies a film link when the native share sheet is unavailable", async ({ page }) => {
  const dialog = page.getByRole("dialog", { name: "Dune" });
  await expect(dialog).toBeVisible();

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => { throw new DOMException("Native share unavailable", "NotAllowedError"); },
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (value: string) => {
        (window as Window & { __copiedFilmUrl?: string }).__copiedFilmUrl = value;
      } },
    });
  });

  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as Window & { __copiedFilmUrl?: string }).__copiedFilmUrl)).toBe(page.url());
  await expect(page.getByRole("status").filter({ hasText: "Link copied." })).toBeVisible();
});

test("a second tap while sharing leaves the clipboard intact", async ({ page }) => {
  const state = await page.evaluateHandle(() => {
    const data = { calls: [] as ShareData[], clipboard: "Existing clipboard", cancel: () => {} };
    let active = false;
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (payload: ShareData) => {
        data.calls.push(payload);
        if (active) throw new DOMException("Share already in progress", "InvalidStateError");
        active = true;
        await new Promise<void>((_resolve, reject) => {
          data.cancel = () => {
            active = false;
            reject(new DOMException("Share cancelled", "AbortError"));
          };
        });
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (value: string) => { data.clipboard = value; } },
    });
    return data;
  });
  const share = page.getByRole("dialog", { name: "Dune" }).getByRole("button", { name: "Share", exact: true });

  await share.click();
  await share.press("Enter");
  expect(await state.evaluate(data => data.clipboard)).toBe("Existing clipboard");
  expect(await state.evaluate(data => data.calls)).toEqual([{ title: "Dune", url: page.url() }]);
  await state.evaluate(data => data.cancel());

  await share.press("Enter");
  await expect.poll(() => state.evaluate(data => data.calls.length)).toBe(2);
  await state.evaluate(data => data.cancel());
  expect(await state.evaluate(data => data.clipboard)).toBe("Existing clipboard");
  await expect(page.getByText("Link copied.", { exact: true })).toBeHidden();
});

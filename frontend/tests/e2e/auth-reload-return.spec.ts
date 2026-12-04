import { expect, test } from "@playwright/test";
import { appApiPath, installHostedAuthFixture } from "./fixtures/hosted-auth";

for (const language of ["uk", "en"] as const) {
  test(`deployed account forms preserve the ${language} film destination through reloads`, async ({ page }) => {
    const film = `/${language}/films/?tmdb=693134&q=Dune#tmdb-cast-title`;
    await installHostedAuthFixture(page.context());
    await page.route(url => Boolean(appApiPath(url.pathname)), route => {
      expect(route.request().method()).toBe("GET");
      const path = appApiPath(new URL(route.request().url()).pathname);
      if (path === "/api/users/me") return route.fulfill({ status: 401, json: {} });
      if (path === "/api/tmdb/movies/693134") return route.fulfill({ json: {
        tmdbId: 693134, title: "Dune: Part Two", releaseDate: "2024-02-27", runtime: 166,
        genres: [], cast: [], directors: [], producers: [], similarTmdbIds: [],
      } });
      return route.fulfill({ json: [] });
    });
    // Both Pages hosts redirect a document request to the static route's directory URL.
    await page.route(url => /\/(?:uk|en)\/(?:login|forgot-password|register)$/.test(url.pathname), route => {
      const url = new URL(route.request().url());
      url.pathname += "/";
      return route.fulfill({ status: 308, headers: { location: url.href } });
    });

    await page.setViewportSize({ width: language === "uk" ? 393 : 1440, height: 900 });
    await page.goto(film.slice(1));
    const returnTo = () => page.evaluate(() => window.history.state?.usr?.returnTo);
    await page.getByRole("link", { name: language === "uk" ? "Увійти, щоб додати фільм" : "Sign in to add film", exact: true }).click();
    expect(await returnTo()).toBe(film);
    await page.reload();
    await expect(page.locator("#login-page-title")).toBeVisible();
    expect(await returnTo()).toBe(film);

    await page.getByRole("link", { name: language === "uk" ? "Забули пароль?" : "Forgot password?", exact: true }).click();
    await page.reload();
    await expect(page.locator("#forgot-password-title")).toBeVisible();
    expect(await returnTo()).toBe(film);

    await page.locator('main a[href*="/register"]').click();
    await page.reload();
    await expect(page.locator("#register-page-title")).toBeVisible();
    expect(await returnTo()).toBe(film);
  });
}

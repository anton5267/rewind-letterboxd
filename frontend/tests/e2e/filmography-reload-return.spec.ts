import { expect, test } from "@playwright/test";
import { appApiPath, installHostedAuthFixture } from "./fixtures/hosted-auth";

const film = { id: 19, title: "Test Film", releaseDate: "2020-06-01", photoUrl: null, rating: null };
const actor = { id: 552, name: "Test Actor", characterName: "Lead Role", photoUrl: null };

for (const language of ["uk", "en"] as const) {
  test(`reloading a deployed film or filmography preserves the ${language} return link and focus`, async ({ page }) => {
    const filmPath = `/${language}/films/19/`;
    const personPath = `/${language}/people/actor/552`;
    const initialFilm = `${filmPath}?audit=credits#credits`;

    await installHostedAuthFixture(page.context());
    await page.route(url => Boolean(appApiPath(url.pathname)), route => {
      expect(route.request().method()).toBe("GET");
      const path = appApiPath(new URL(route.request().url()).pathname);
      if (path === "/api/users/me") return route.fulfill({ status: 401, json: {} });
      if (path === "/api/movies/19/details") return route.fulfill({ json: {
        ...film, actors: [actor], directors: [], producers: [], genres: [], externalRatings: [], similarMovies: [],
      } });
      if (path === "/api/movies/19/reviews") return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
      if (path === "/api/actors/552") return route.fulfill({ json: {
        ...actor, type: "ACTOR", films: [{ ...film, characterName: actor.characterName }],
        relatedPeople: [{ id: 880, type: "WRITER" }],
      } });
      if (path === "/api/writers/880") return route.fulfill({ json: {
        id: 880, name: actor.name, type: "WRITER", films: [film],
      } });
      return route.fulfill({ json: [] });
    });

    await page.setViewportSize({ width: language === "uk" ? 393 : 1440, height: 900 });
    await page.goto(initialFilm.slice(1));

    const credit = page.getByRole("link", { name: /Test Actor/ }).filter({ visible: true }).first();
    await credit.click();
    await expect(page.getByRole("heading", { name: actor.name, exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: actor.name, exact: true })).toBeVisible();
    const toSourceFilm = page.locator('main a[href$="?audit=credits#credits"]').filter({ visible: true }).first();
    await expect(toSourceFilm).toBeVisible();
    await toSourceFilm.click();
    await expect(page).toHaveURL(url => url.pathname.replace(/\/$/, "") === filmPath.slice(0, -1) && url.search === "?audit=credits" && url.hash === "#credits");
    await expect(credit).toBeFocused();

    await credit.click();
    const poster = page.locator('section[aria-labelledby="filmography-title"]').getByRole("link", { name: /Test Film/ });
    await poster.click();
    await expect(page.getByRole("heading", { name: film.title, exact: true, level: 1 })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: film.title, exact: true, level: 1 })).toBeVisible();
    const toFilmography = page.getByRole("link", { name: /^(Назад|Back)$/ }).and(page.locator(`a[href*="${personPath}"]`)).first();
    await toFilmography.click();
    await expect(page).toHaveURL(url => url.pathname.replace(/\/$/, "").endsWith(personPath));
    await expect(poster).toBeFocused();

    const writerFilters = "?person-writer-880-sort=oldest&person-writer-880-decade=2020";
    await page.goto(`${personPath.slice(1)}/${writerFilters}`);
    const writing = page.getByRole("region", { name: language === "uk" ? "Сценарні роботи" : "Writing Credits", exact: true });
    const writingPoster = writing.getByRole("link", { name: /Test Film/ });
    await writingPoster.click();
    await expect(page.getByRole("heading", { name: film.title, exact: true, level: 1 })).toBeVisible();
    await page.reload();
    const toWriting = page.getByRole("link", { name: /^(Назад|Back)$/ }).and(page.locator(`a[href$="${writerFilters}"]`)).first();
    await toWriting.click();
    await expect(page).toHaveURL(url => url.pathname.replace(/\/$/, "").endsWith(personPath) && url.search === writerFilters);
    await expect(writingPoster).toBeFocused();
  });
}

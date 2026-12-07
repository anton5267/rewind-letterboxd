import { expect as baseExpect, test, type Page } from "@playwright/test";

const expect = baseExpect.configure({ timeout: 15_000 });

async function getWithNetworkRetry(page: Page, url: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await page.request.get(url, { timeout: 15_000 });
    } catch (error) {
      if (!String(error).includes("ECONNRESET") || attempt === 2) throw error;
      await page.waitForTimeout(250 * (attempt + 1));
    }
  }
  throw new Error("Unreachable: request retry loop ended without a response.");
}

test("published home, public catalogue, and guest account routing", async ({ page, baseURL }) => {
  // The production smoke waits on live Supabase responses across several routes.
  test.setTimeout(120_000);
  const site = new URL(baseURL!);
  if (site.hostname === "anton5267.github.io" && site.pathname === "/") site.pathname = "/rewind-letterboxd/";
  if (!site.pathname.endsWith("/")) site.pathname += "/";
  const siteUrl = (route: string) => new URL(route, site).href;
  const visit = async (route: string) => {
    const [config] = await Promise.all([
      page.waitForResponse(response => response.ok()
        && response.request().method() === "GET"
        && new URL(response.url()).pathname.endsWith("/api/site/config"), { timeout: 15_000 }),
      page.goto(siteUrl(route)),
    ]);
    await config.finished();
    if (route.endsWith("/home/")) {
      await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
    }
  };
  await page.setViewportSize({ width: 320, height: 844 });
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  const homeResponse = await getWithNetworkRetry(page, siteUrl("uk/home/"));
  expect(homeResponse.status()).toBe(200);
  expect(homeResponse.headers()["content-type"]).toContain("text/html");
  expect(await homeResponse.text()).toContain("<title>Ваш кіножурнал | REWIND</title>");

  const sitemapResponse = await getWithNetworkRetry(page, siteUrl("sitemap.xml"));
  expect(sitemapResponse.status()).toBe(200);
  const sitemap = await sitemapResponse.text();
  const sitemapUrls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
  expect(sitemapUrls.length).toBeGreaterThan(6);
  expect(new Set(sitemapUrls).size).toBe(sitemapUrls.length);
  expect(sitemapUrls).toContain(siteUrl("uk/films/33/"));
  expect(sitemapUrls).toContain(siteUrl("en/people/actor/286/"));

  const robotsResponse = await getWithNetworkRetry(page, siteUrl("robots.txt"));
  expect(robotsResponse.status()).toBe(200);
  expect(await robotsResponse.text()).toContain("Sitemap: " + siteUrl("sitemap.xml"));

  await visit("uk/home/");
  await expect(page.getByRole("heading", { name: "Позначайте переглянуті фільми. Зберігайте ті, що хочете подивитися. Діліться враженнями з друзями." })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await visit("uk/films/");
  await expect(page.getByRole("heading", { name: "Фільми", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /The Wrecking Crew/ })).toBeVisible();
  await page.locator("#film-search-year").fill("2026");
  await page.locator("#film-search-rating").selectOption("4");
  await expect(page.getByRole("link", { name: /Send Help/ })).toBeVisible();
  await page.locator("#film-search-rating").selectOption("");
  await page.locator("#film-search-year").fill("");
  await page.locator("#film-search-genre").selectOption({ label: "Бойовик" });
  await expect(page.getByRole("link", { name: /The Running Man/ })).toBeVisible();

  await visit("uk/search/");
  await page.locator("#global-search-query").fill("The Running Man");
  await page.getByRole("button", { name: "Пошук" }).click();
  const film = page.getByRole("link", { name: /The Running Man/ });
  await expect(film).toBeVisible();
  const movieUrl = await film.getAttribute("href");
  expect(movieUrl).toBeTruthy();
  const movieResponse = await getWithNetworkRetry(page, `${movieUrl!.replace(/\/+$/, "")}/`);
  expect(movieResponse.status()).toBe(200);
  expect(await movieResponse.text()).toContain("<title>The Running Man (2025) | REWIND</title>");
  const movieId = new URL(movieUrl!, page.url()).pathname.match(/\/films\/(\d+)\/?$/)?.[1];
  expect(movieId).toBeTruthy();
  const [detailsResponse] = await Promise.all([
    page.waitForResponse(response => response.request().method() === "GET"
      && new URL(response.url()).pathname.endsWith(`/api/movies/${movieId}/details`)),
    film.click(),
  ]);
  expect(detailsResponse.status()).toBe(200);
  const details = await detailsResponse.json() as { durationMinutes: number };
  expect(details.durationMinutes).toBeGreaterThan(0);
  const movieTitle = page.locator("#movie-title");
  await expect(movieTitle).toHaveText("The Running Man");
  const movieHero = movieTitle.locator("..");
  await expect(movieHero.getByText("Бойовик", { exact: true })).toBeVisible();
  await expect(movieHero.getByText(`${details.durationMinutes} хв`, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Актори та знімальна група" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Оцінки & Огляди" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Оцінки & Огляди" }).getByText("TMDB", { exact: true })).toBeVisible();
  const actorLink = page.getByRole("region", { name: "Актори та знімальна група" }).locator('a[href*="/people/actor/"]').first();
  const actorName = (await actorLink.locator("strong").textContent())?.trim();
  const actorUrl = await actorLink.getAttribute("href");
  expect(actorUrl).toBeTruthy();
  const actorResponse = await getWithNetworkRetry(page, `${actorUrl!.replace(/\/+$/, "")}/`);
  expect(actorResponse.status()).toBe(200);
  expect(await actorResponse.text()).toContain('rel="canonical"');
  await actorLink.click();
  await expect(page.getByRole("heading", { name: actorName })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Фільми за участі" })).toBeVisible();
  await expect(page.getByRole("link", { name: /The Running Man/ })).toBeVisible();
  await visit("uk/search/");
  const globalSearch = page.locator("#global-search-query");
  await globalSearch.fill("Rachel McAdams");
  await page.getByRole("button", { name: "Пошук" }).click();
  await page.getByRole("button", { name: "Показати результати" }).click({ timeout: 15_000 });
  await page.getByRole("listbox").getByRole("option", { name: /^Актори й команда/ }).click({ timeout: 15_000 });
  const person = page.getByRole("link", { name: /Rachel McAdams/ });
  await expect(person).toContainText("Актори");
  await person.click();
  await expect(page.getByRole("heading", { name: "Rachel McAdams" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Фільми за участі" })).toBeVisible();
  await page.getByRole("link", { name: "REWIND" }).click();
  await expect(page).toHaveURL(url => url.href.replace(/\/$/, "") === siteUrl("uk/home"));
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  const englishHomeResponse = await getWithNetworkRetry(page, siteUrl("en/home/"));
  expect(englishHomeResponse.status()).toBe(200);
  expect(await englishHomeResponse.text()).toContain("<title>Your film diary | REWIND</title>");
  await visit("en/home/");
  await expect(page.getByRole("heading", { name: "Track films you’ve watched. Save those you want to see. Tell your friends what’s good." })).toBeVisible();
  await visit("en/films/");
  await expect(page.getByRole("heading", { name: "Films", exact: true })).toBeVisible();
  await expect(page.locator("#film-search-genre").getByRole("option", { name: "Action", exact: true })).toBeAttached();
  await page.setViewportSize({ width: 320, height: 844 });
  await visit("uk/home/");
  await expect(page.getByRole("heading", { name: "Позначайте переглянуті фільми. Зберігайте ті, що хочете подивитися. Діліться враженнями з друзями." })).toBeVisible();

  await visit("uk/profile/");
  await expect(page).toHaveURL(siteUrl("uk/login/"));
  await expect(page.getByRole("heading", { name: "З поверненням" })).toBeVisible();
  await expect(page.getByLabel("Електронна пошта")).toBeVisible();
  await visit("uk/home/");
  await expect(page.getByRole("heading", { name: "Позначайте переглянуті фільми. Зберігайте ті, що хочете подивитися. Діліться враженнями з друзями." })).toBeVisible();

  await visit("en/messages/");
  await expect(page).toHaveURL(siteUrl("en/login/"));
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect.poll(() => pageErrors).toEqual([]);
});

import { expect, test } from "@playwright/test";

const fontAwesomeCss = "/fontawesome/css/all.min.css";

test("mobile catalogue and lists render their icons without downloading the full fonts", async ({ page }) => {
  const fullFontRequests: string[] = [];
  page.on("request", request => {
    if (/\/(fa-solid-900|fa-regular-400)\.woff2$/.test(new URL(request.url()).pathname)) fullFontRequests.push(request.url());
  });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (path === "/api/genres" || path.startsWith("/api/tags")) return route.fulfill({ json: [] });
    if (path === "/api/movies/search") return route.fulfill({ json: {
      content: [{ id: 1, title: "Poster icon fixture", photoUrl: null, releaseDate: "2025-01-01", rating: 4 }],
      number: 0, size: 24, totalPages: 1, totalElements: 1,
    } });
    return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0 } });
  });

  for (const [route, icons] of [
    ["/uk/films/", [["sliders", "\uf1de"]]],
    ["/uk/lists/discover/", [["chevron-left", "\uf053"], ["clock-rotate-left", "\uf1da"]]],
  ] as const) {
    await page.goto(route);
    if (route.includes("/films/")) {
      const poster = page.getByRole("link", { name: /Poster icon fixture.+/ }).first();
      await poster.focus();
      await expect(poster.locator("[data-poster-hover-overlay]")).toHaveCSS("opacity", "1");
      const tray = poster.locator("[data-poster-action-tray]");
      await expect(tray.locator(".fa-eye")).toHaveCSS("font-family", '"Rewind Startup Icons"');
      await expect(tray.locator(".fa-heart")).toHaveCSS("font-family", '"Rewind Startup Icons"');
      await expect(tray.locator(".fa-ellipsis")).toHaveCSS("font-family", '"Rewind Startup Icons"');
      await expect.poll(() => page.evaluate(() => performance.getEntriesByName(new URL("/fontawesome/webfonts/rewind-startup-icons-regular.woff2", location.origin).href).length)).toBe(1);
    }
    for (const [icon, glyph] of icons) {
      const visibleIcon = page.locator(`.fa-${icon}:visible`).first();
      await expect(visibleIcon).toBeVisible();
      await expect(visibleIcon).toHaveCSS("font-family", '"Rewind Startup Icons"');
      expect(await visibleIcon.evaluate(element => getComputedStyle(element, "::before").content)).toBe(`"${glyph}"`);
      await expect.poll(() => page.evaluate(() => performance.getEntriesByName(new URL("/fontawesome/webfonts/rewind-startup-icons.woff2", location.origin).href).length)).toBe(1);
    }
  }
  expect(fullFontRequests).toEqual([]);
});

test("Font Awesome does not block DOMContentLoaded while its stylesheet downloads", async ({ page }) => {
  let releaseStylesheet!: () => void;
  const stylesheetGate = new Promise<void>(resolve => { releaseStylesheet = resolve; });

  await page.route(`**${fontAwesomeCss}`, async route => {
    await stylesheetGate;
    await route.fulfill({ status: 200, contentType: "text/css", body: ".fa-solid::before { content: 'icon'; }" });
  });

  try {
    const stylesheetRequest = page.waitForRequest(request => new URL(request.url()).pathname === fontAwesomeCss, { timeout: 2_000 });
    await page.goto("/", { waitUntil: "domcontentloaded", timeout: 4_000 });
    await stylesheetRequest;
    await expect.poll(() => page.evaluate(() => document.readyState)).not.toBe("loading");

    releaseStylesheet();
    const stylesheet = page.locator(`head link[href$="${fontAwesomeCss}"]`);
    await expect(stylesheet).toHaveAttribute("rel", "stylesheet");
    await expect.poll(() => page.evaluate(() => {
      const probe = document.createElement("i");
      probe.className = "fa-solid";
      document.body.append(probe);
      const content = getComputedStyle(probe, "::before").content;
      probe.remove();
      return content;
    })).toBe('"icon"');
  } finally {
    releaseStylesheet();
  }
});

test("Font Awesome still applies when its preload finishes before the loader runs", async ({ page }) => {
  await page.addInitScript(() => {
    const getEntriesByName = performance.getEntriesByName.bind(performance);
    Object.defineProperty(performance, "getEntriesByName", {
      configurable: true,
      value: (name: string, type?: string) => name.includes("fontawesome") ? [] : getEntriesByName(name, type),
    });
  });

  let releaseLoader!: () => void;
  const loaderGate = new Promise<void>(resolve => { releaseLoader = resolve; });
  await page.route("**/fontawesome-nonblocking.js", async route => {
    await loaderGate;
    await route.continue();
  });
  await page.route(`**${fontAwesomeCss}`, route => route.fulfill({
    status: 200,
    contentType: "text/css",
    body: ".fa-solid::before { content: 'cached icon'; }",
  }));

  const navigation = page.goto("/", { waitUntil: "load", timeout: 8_000 });
  try {
    await page.waitForEvent("requestfinished", {
      predicate: request => new URL(request.url()).pathname === fontAwesomeCss,
      timeout: 4_000,
    });
    releaseLoader();
    await navigation;
    await page.waitForLoadState("load");

    const stylesheet = page.locator(`head link[href$="${fontAwesomeCss}"]`);
    await expect(stylesheet).toHaveAttribute("rel", "stylesheet");
    await expect.poll(() => page.evaluate(() => {
      const probe = document.createElement("i");
      probe.className = "fa-solid";
      document.body.append(probe);
      const content = getComputedStyle(probe, "::before").content;
      probe.remove();
      return content;
    })).toBe('"cached icon"');
  } finally {
    releaseLoader();
    await navigation.catch(() => undefined);
  }
});

test("Font Awesome local fonts swap immediately instead of blocking icons", async ({ page }) => {
  const stylesheet = await page.request.get(fontAwesomeCss);
  expect(stylesheet.ok()).toBe(true);
  const css = await stylesheet.text();
  expect(css).toContain("font-display:swap");

  for (const font of ["fa-solid-900.woff2", "fa-regular-400.woff2", "fa-brands-400.woff2"]) {
    const response = await page.request.get(`/fontawesome/webfonts/${font}`);
    expect(response.ok(), font).toBe(true);
    expect(response.headers()["content-type"] ?? "").toMatch(/font|octet-stream/i);
  }
});

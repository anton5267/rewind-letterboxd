import { expect, test } from "@playwright/test";

const emptyPage = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 20 };

test("empty Journal keeps the browse action inside its card when text wraps", async ({ page }) => {
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
  await page.route("**/api/journal/articles?*", route => route.fulfill({ json: emptyPage }));
  for (const locale of ["uk", "en"]) {
    await page.goto(`/${locale}/journal`);
    const card = page.locator("main [class*='emptyState']");
    await expect(card).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 360, 380, 393]) {
      await page.setViewportSize({ width, height: 852 });
      const bounds = (await card.boundingBox())!;
      const action = (await card.getByRole("link").boundingBox())!;
      expect(action.y + action.height).toBeLessThanOrEqual(bounds.y + bounds.height - 16);
      expect(action.x + action.width).toBeLessThanOrEqual(bounds.x + bounds.width - 16);
      if (width === 393) expect(bounds.height).toBe(112);
    }
  }
});

test("mobile Journal keeps filters available while a changed feed loads", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  let releaseFilteredFeed!: () => void;
  let signalFilteredRequest!: () => void;
  const filteredGate = new Promise<void>(resolve => { releaseFilteredFeed = resolve; });
  const filteredRequested = new Promise<void>(resolve => { signalFilteredRequest = resolve; });
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === "/api/site/config") return route.fulfill({ json: {} });
    if (url.pathname === "/api/journal/articles/archive") return route.fulfill({ json: [] });
    if (url.pathname === "/api/journal/articles" && url.searchParams.has("category")) {
      signalFilteredRequest();
      await filteredGate;
      return route.fulfill({ json: emptyPage });
    }
    if (url.pathname === "/api/journal/articles") return route.fulfill({ json: {
      content: [{ id: 1, slug: "first-story", language: "uk", category: "COMMUNITY", title: "Перша стаття", excerpt: "Короткий опис", publishedAt: "2026-01-01T00:00:00Z" }],
      totalPages: 1, totalElements: 1, number: 0, size: 20,
    } });
    return route.fulfill({ json: [] });
  });

  await page.goto("/uk/journal");
  const main = page.locator("main:not([class*='routeLoading'])");
  const category = main.getByRole("combobox");
  await expect(category).toBeVisible();
  await category.selectOption("Community");
  await filteredRequested;
  await expect(main.locator("[class*='toolbar']")).toBeVisible();
  releaseFilteredFeed();
  await expect(main.getByText("Опублікованих статей поки немає.", { exact: true })).toBeVisible();
});

test("mobile Journal empty state keeps the title in place while articles load", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.addInitScript(() => {
    const shifts: number[] = [];
    Object.defineProperty(window, "__rewindLayoutShifts", { value: shifts, configurable: true });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries() as (PerformanceEntry & { hadRecentInput?: boolean; value?: number })[]) {
        if (!entry.hadRecentInput) shifts.push(entry.value ?? 0);
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  let releaseArticles!: () => void;
  let signalArticlesRequest!: () => void;
  const articleGate = new Promise<void>(resolve => { releaseArticles = resolve; });
  const articlesRequested = new Promise<void>(resolve => { signalArticlesRequest = resolve; });
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/site/config") return route.fulfill({ json: {} });
    if (pathname === "/api/journal/articles/archive") return route.fulfill({ json: [] });
    if (pathname === "/api/journal/articles") {
      signalArticlesRequest();
      await articleGate;
      return route.fulfill({ json: emptyPage });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto("/uk/journal", { waitUntil: "domcontentloaded" });
  const main = page.getByRole("main");
  const title = page.getByRole("heading", { level: 1, name: "Журнал" });
  await articlesRequested;
  await expect(main).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("[class*='loadingStatus']")).toBeVisible();
  const loadingTitleY = await title.evaluate(element => element.getBoundingClientRect().top);
  releaseArticles();
  await expect(page.getByText("Опублікованих статей поки немає.", { exact: true })).toBeVisible();
  await expect(main).toHaveAttribute("aria-busy", "false");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(100);

  const result = await page.evaluate(() => ({
    titleY: document.querySelector("main h1")!.getBoundingClientRect().top,
    cls: (window as Window & { __rewindLayoutShifts: number[] }).__rewindLayoutShifts.reduce((sum, value) => sum + value, 0),
  }));
  expect(result.titleY).toBeCloseTo(loadingTitleY, 1);
  expect(result.cls).toBeLessThan(0.1);
});

test("mobile Journal remains stable when the empty archive responds after the article feed", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.addInitScript(() => {
    const shifts: number[] = [];
    Object.defineProperty(window, "__rewindLayoutShifts", { value: shifts, configurable: true });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries() as (PerformanceEntry & { hadRecentInput?: boolean; value?: number })[]) {
        if (!entry.hadRecentInput) shifts.push(entry.value ?? 0);
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  let releaseArchive!: () => void;
  let signalArchiveRequest!: () => void;
  const archiveGate = new Promise<void>(resolve => { releaseArchive = resolve; });
  const archiveRequested = new Promise<void>(resolve => { signalArchiveRequest = resolve; });
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/site/config") return route.fulfill({ json: {} });
    if (pathname === "/api/journal/articles/archive") {
      signalArchiveRequest();
      await archiveGate;
      return route.fulfill({ json: [] });
    }
    if (pathname === "/api/journal/articles") return route.fulfill({ json: emptyPage });
    return route.fulfill({ json: [] });
  });

  await page.goto("/uk/journal", { waitUntil: "domcontentloaded" });
  const main = page.getByRole("main");
  const title = page.getByRole("heading", { level: 1, name: "Журнал" });
  await archiveRequested;
  await expect(main).toHaveAttribute("aria-busy", "true");
  await expect(main.locator("select")).toBeVisible();
  await expect(main.getByText("Опублікованих статей поки немає.", { exact: true })).toBeVisible();
  await expect(page.locator("aside")).toBeVisible();
  const loadingTitleY = await title.evaluate(element => element.getBoundingClientRect().top);
  releaseArchive();
  await expect(page.getByText("Опублікованих статей поки немає.", { exact: true })).toBeVisible();
  await expect(main).toHaveAttribute("aria-busy", "false");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(100);

  const result = await page.evaluate(() => ({
    titleY: document.querySelector("main h1")!.getBoundingClientRect().top,
    cls: (window as Window & { __rewindLayoutShifts: number[] }).__rewindLayoutShifts.reduce((sum, value) => sum + value, 0),
  }));
  expect(result.titleY).toBeCloseTo(loadingTitleY, 1);
  expect(result.cls).toBeLessThan(0.1);
});

test("mobile Journal reserves footer logo space before the image loads", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/journal/articles/archive") return route.fulfill({ json: [] });
    if (pathname === "/api/journal/articles") return route.fulfill({ json: emptyPage });
    return route.fulfill({ json: [] });
  });
  let releaseLogo!: () => void;
  let signalLogoRequest!: () => void;
  const logoGate = new Promise<void>(resolve => { releaseLogo = resolve; });
  const logoRequested = new Promise<void>(resolve => { signalLogoRequest = resolve; });
  await page.route("**/logo.png", async route => {
    signalLogoRequest();
    await logoGate;
    await route.continue();
  });

  await page.goto("/uk/journal", { waitUntil: "domcontentloaded" });
  const footerLogo = page.locator("footer img[alt='REWIND']");
  await expect(footerLogo).toHaveCount(1);
  const logoFrame = page.locator("footer [class*='logo']");
  await logoRequested;
  const beforeLoad = await logoFrame.evaluate(frame => {
    const rect = frame.getBoundingClientRect();
    return { complete: (frame.querySelector("img") as HTMLImageElement).complete, width: rect.width, height: rect.height };
  });
  expect(beforeLoad.complete).toBe(false);
  expect(beforeLoad).toMatchObject({ width: 184, height: 30 });
  releaseLogo();
  await expect.poll(() => footerLogo.evaluate(image => (image as HTMLImageElement).complete)).toBe(true);
  const afterLoad = await logoFrame.evaluate(frame => {
    const rect = frame.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });
  expect(afterLoad).toEqual({ width: 184, height: 30 });
});

test("mobile Journal error state matches the UK and EN Figma drafts", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
  await page.route("**/api/journal/articles?*", route => route.fulfill({ status: 503, json: {} }));

  for (const locale of ["uk", "en"] as const) {
    await page.goto(`/${locale}/journal`);
    const message = locale === "uk" ? "Не вдалося завантажити журнал." : "Could not load the journal.";
    const retry = locale === "uk" ? "Спробувати ще" : "Retry";
    const notice = page.locator("[class*='error']").filter({ hasText: message });
    await expect(notice).toBeVisible();
    await expect(notice.getByRole("button", { name: retry, exact: true })).toBeVisible();

    const geometry = await page.evaluate(() => {
      const rect = (element: Element | null) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y + window.scrollY, width: box.width, height: box.height };
      };
      const error = document.querySelector("[class*='error']");
      return { intro: rect(document.querySelector("main > section")), title: rect(document.querySelector("main > section h1")), toolbar: rect(document.querySelector("select")), error: rect(error), retry: rect(error?.querySelector("button") ?? null), retryText: rect(error?.querySelector("button")?.firstElementChild ?? null) };
    });
    console.log(`JOURNAL_${locale.toUpperCase()}_ERROR`, JSON.stringify(geometry));
    expect(geometry.intro).toMatchObject({ x: 16, y: 64, width: 361, height: 96 });
    expect(geometry.title).toMatchObject({ x: 16, y: 84, width: 150, height: 38 });
    expect(geometry.toolbar).toMatchObject({ x: 16, width: 361, height: 44 });
    expect(Math.abs(geometry.toolbar!.y - 188)).toBeLessThanOrEqual(1);
    expect(geometry.error).toMatchObject({ x: 16, width: 361, height: 135 });
    expect(Math.abs(geometry.error!.y - 253)).toBeLessThanOrEqual(1);
    expect(geometry.retry).toMatchObject({ width: 150, height: 44 });
    expect(Math.abs(geometry.retry!.x - 32)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.retry!.y - 327)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `../artifacts/visual-audit-20261124/journal/rewind-journal-error-${locale}-mobile-393.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  }
  await page.setViewportSize({ width: 320, height: 852 });
  await page.goto("/en/journal");
  await expect(page.locator("[class*='error']")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("mobile Journal loading status reserves the empty-result frame", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
  let releaseFeed!: () => void;
  let signalRequest!: () => void;
  const gate = new Promise<void>(resolve => { releaseFeed = resolve; });
  const requestStarted = new Promise<void>(resolve => { signalRequest = resolve; });
  await page.route("**/api/journal/articles?*", async route => {
    signalRequest();
    await gate;
    return route.fulfill({ json: emptyPage });
  });

  await page.goto("/uk/journal");
  await requestStarted;
  const loading = page.locator("[class*='loadingStatus']");
  await expect(loading).toBeVisible();
  await expect(page.locator("main:not([class*='routeLoading']) [class*='toolbar']")).toBeHidden();
  expect(await loading.boundingBox()).toMatchObject({ x: 16, y: 160, width: 361, height: 112 });
  await page.screenshot({ path: "../artifacts/visual-audit-20261127/mobile-journal-implementation/rewind-journal-loading-uk-mobile-393.png" });
  releaseFeed();
  await expect(page.getByText("Опублікованих статей поки немає.", { exact: true })).toBeVisible();
});

test("English mobile Journal loading status reserves the empty-result frame", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));
  let releaseFeed!: () => void;
  let signalRequest!: () => void;
  const gate = new Promise<void>(resolve => { releaseFeed = resolve; });
  const requestStarted = new Promise<void>(resolve => { signalRequest = resolve; });
  await page.route("**/api/journal/articles?*", async route => {
    signalRequest();
    await gate;
    return route.fulfill({ json: emptyPage });
  });

  await page.goto("/en/journal");
  await requestStarted;
  const loading = page.locator("[class*='loadingStatus']");
  await expect(loading).toBeVisible();
  await expect(page.locator("main:not([class*='routeLoading']) [class*='toolbar']")).toBeHidden();
  expect(await loading.boundingBox()).toMatchObject({ x: 16, y: 160, width: 361, height: 112 });
  await page.screenshot({ path: "../artifacts/visual-audit-20261127/mobile-journal-implementation/rewind-journal-loading-en-mobile-393.png" });
  releaseFeed();
  await expect(page.getByText("No published articles yet.", { exact: true })).toBeVisible();
});

test("mobile populated Journal uses its implementation-created editorial card design", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  const coverUrls = [1, 2, 3].map(index => `https://journal-fixture.invalid/cover-${index}.jpg`);
  await page.route("https://journal-fixture.invalid/**", route => route.fulfill({
    status: 200,
    contentType: "image/jpeg",
    body: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAqf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/Aaf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/Aaf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/Aqf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IV//2gAMAwEAAgADAAAAEP/EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQMBAT8QH//EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQIBAT8QH//EABQQAQAAAAAAAAAAAAAAAAAAABD/2gAIAQEAAT8QH//Z", "base64"),
  }));
  await page.route("**/api/journal/articles/archive?*", route => route.fulfill({ json: [] }));

  for (const locale of ["en", "uk"] as const) {
    const english = locale === "en";
    const articles = [
      {
        id: 91001, slug: `christmas-adventures-${locale}`, language: locale, category: "COMMUNITY",
        title: english ? "Movies “Christmas Adventures”" : "Різдвяні пригоди",
        excerpt: english ? "A joyful holiday story brings familiar faces together for one unforgettable Christmas adventure." : "Тепла різдвяна історія збирає знайомі обличчя у незабутній святковій пригоді.",
        content: "Editorial fixture article.", coverUrl: coverUrls[0], coverImages: coverUrls,
        audioUrl: null, authorName: english ? "REWIND EDITORIAL" : "РЕДАКЦІЯ REWIND", publishedAt: "2025-12-22T12:00:00Z",
      },
      {
        id: 91002, slug: `best-films-2025-${locale}`, language: locale, category: "NEWS",
        title: english ? "Best Films 2025" : "Найкращі фільми 2025",
        excerpt: english ? "The Rewind team highlights the films that defined the year." : "Команда Rewind згадує фільми, які визначили цей рік.",
        content: "Editorial fixture article.", coverUrl: coverUrls[1], coverImages: null,
        audioUrl: null, authorName: english ? "REWIND EDITORIAL" : "РЕДАКЦІЯ REWIND", publishedAt: "2025-11-13T12:00:00Z",
      },
    ];
    await page.route("**/api/journal/articles?*", route => route.fulfill({ json: { content: articles, totalPages: 1, totalElements: 2 } }));
    await page.goto(`/${locale}/journal`);
    const title = english ? "Movies “Christmas Adventures”" : "Різдвяні пригоди";
    await expect(page.getByRole("heading", { level: 3, name: title })).toBeVisible();
    await expect(page.getByRole("link", { name: english ? "Read story" : "Читати статтю" })).toBeVisible();
    await expect(page.locator("article").first().locator("time")).toHaveText(english ? "Dec 22, 2025" : "22 грудня 2025");
    const geometry = await page.evaluate(() => {
      const rect = (element: Element | null) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y + window.scrollY, width: box.width, height: box.height };
      };
      const cards = Array.from(document.querySelectorAll("article"));
      const first = cards[0];
      const second = cards[1];
      return {
        featureMeta: rect(first?.querySelector("[class*='cardMeta']") ?? null),
        featureTitle: rect(first?.querySelector("h3") ?? null),
        featureExcerpt: rect(first?.querySelector("[class*='cardBody'] p") ?? null),
        featureFooter: rect(first?.querySelector("[class*='cardFooter']") ?? null),
        featureByline: rect(first?.querySelector("[class*='byline']") ?? null),
        featureButton: rect(first?.querySelector("[class*='readLink']") ?? null),
        collage: rect(first?.querySelector("[data-journal-cover]") ?? first?.querySelector("a[class*='cover']") ?? null),
        coverLink: rect(first?.querySelector("a[class*='cover']") ?? null),
        poster: rect(first?.querySelector("[class*='thumb']") ?? null),
        secondMeta: rect(second?.querySelector("[class*='cardMeta']") ?? null),
        secondTitle: rect(second?.querySelector("h3") ?? null),
        secondExcerpt: rect(second?.querySelector("[class*='cardBody'] p") ?? null),
        secondCover: rect(second?.querySelector("[class*='cover']") ?? null),
        secondPoster: rect(second?.querySelector("[class*='thumb']") ?? null),
      };
    });
    console.log(`JOURNAL_${locale.toUpperCase()}_POPULATED`, JSON.stringify(geometry));
    expect(geometry.featureMeta).toMatchObject({ x: 16, width: 361 });
    expect(Math.abs(geometry.featureMeta!.y - 253)).toBeLessThanOrEqual(1);
    expect(geometry.featureTitle).toMatchObject({ x: 16, width: 361, height: 24 });
    expect(Math.abs(geometry.featureTitle!.y - 274)).toBeLessThanOrEqual(1);
    expect(geometry.featureExcerpt && Math.abs(geometry.featureExcerpt.y - 326)).toBeLessThanOrEqual(1);
    expect(geometry.featureByline!.x).toBeGreaterThanOrEqual(250);
    expect(geometry.featureButton).toMatchObject({ x: 16, width: 127, height: 40 });
    expect(geometry.collage).toMatchObject({ x: 16, width: 361 });
    expect(Math.abs(geometry.collage!.height - 203)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.collage!.y - 423)).toBeLessThanOrEqual(1);
    expect(geometry.coverLink).toMatchObject({ x: 16, width: 361 });
    expect(Math.abs(geometry.coverLink!.height - 203)).toBeLessThanOrEqual(1);
    expect(geometry.poster).toMatchObject({ x: 0, y: 0, width: 0, height: 0 });
    expect(geometry.secondMeta).toMatchObject({ x: 16, width: 361 });
    expect(Math.abs(geometry.secondMeta!.y - 678)).toBeLessThanOrEqual(1);
    expect(geometry.secondTitle).toMatchObject({ x: 16, width: 361, height: 24 });
    expect(Math.abs(geometry.secondTitle!.y - 699)).toBeLessThanOrEqual(1);
    expect(geometry.secondExcerpt).toMatchObject({ x: 16, width: 361 });
    expect(Math.abs(geometry.secondExcerpt!.y - 732)).toBeLessThanOrEqual(1);
    expect(geometry.secondCover).toMatchObject({ x: 16, width: 361 });
    expect(Math.abs(geometry.secondCover!.height - 203)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.secondCover!.y - 774)).toBeLessThanOrEqual(1);
    expect(geometry.secondPoster).toMatchObject({ x: 0, y: 0, width: 0, height: 0 });
    await expect(page.getByRole("link", { name: english ? "Read story" : "Читати статтю" })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.screenshot({ path: `../artifacts/visual-audit-20261127/mobile-journal-implementation/rewind-journal-populated-${locale}-mobile-393.png` });
  }
  await page.setViewportSize({ width: 320, height: 852 });
  await page.goto("/uk/journal");
  await expect(page.getByRole("heading", { level: 3, name: "Різдвяні пригоди" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

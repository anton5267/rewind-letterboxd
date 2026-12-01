import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

test("mobile Admin Settings renders UK/EN controls and saves the backup policy", async ({ context, page }) => {
  test.setTimeout(90_000);
  await installHostedAuthFixture(context);
  await seedHostedAuthSession(context);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.route("https://images.example.invalid/lola-james.png", route => route.fulfill({ path: resolve(process.cwd(), "tests/e2e/fixtures/admin-user-profile-figma/lola-james.png"), contentType: "image/png" }));
  const backupWrites: string[] = [];
  const timezoneWrites: string[] = [];
  const fontWrites: string[] = [];
  const paletteWrites: string[] = [];
  const policyWrites: Array<{ key: string; value: string }> = [];
  const baseWrites: Array<{ key: string; value: string }> = [];
  let currentSiteTimezone = "Europe/Kyiv";
  let currentSiteFont = "inter";
  let currentSiteLogoUrl: string | null = null;
  let logoUploads = 0;
  let logoResets = 0;
  let currentPalette = { teal: "#5A8A90", stone: "#938D7D", amber: "#D69251", background: "#000000", surface: "#FFFFFF" };
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ json: {
      id: 900010, username: "admin-fixture", role: "ADMIN", displayName: "Lola James",
      avatarUrl: "https://images.example.invalid/lola-james.png", isHq: true,
    } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/site/config") return route.fulfill({ json: { defaultLocale: "uk", journalEnabled: true, maintenanceMode: false, siteName: "REWIND", siteTimezone: currentSiteTimezone, siteFont: currentSiteFont, siteLogoUrl: currentSiteLogoUrl, themeColors: currentPalette } });
    if (pathname === "/api/notifications/unread-count" || pathname === "/api/conversations/unread-count") return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/admin/settings" && route.request().method() === "GET") return route.fulfill({ json: [
      { key: "site_name", value: "Rewind", updatedBy: null, updatedAt: null },
      { key: "default_locale", value: "uk", updatedBy: null, updatedAt: null },
      { key: "site_timezone", value: "Europe/Kyiv", updatedBy: null, updatedAt: null },
      { key: "site_logo_url", value: currentSiteLogoUrl ? "site/logo" : "", updatedBy: null, updatedAt: null },
      { key: "site_font", value: currentSiteFont, updatedBy: null, updatedAt: null },
      { key: "publication_policy", value: "automatic", updatedBy: null, updatedAt: null },
      { key: "monthly_review_limit", value: "999", updatedBy: null, updatedAt: null },
      { key: "monthly_list_limit", value: "999", updatedBy: null, updatedAt: null },
      { key: "content_character_limit", value: "999", updatedBy: null, updatedAt: null },
      { key: "catalog_refresh_frequency", value: "daily", updatedBy: null, updatedAt: null },
      { key: "maintenance_mode", value: "false", updatedBy: null, updatedAt: null },
      { key: "journal_enabled", value: "true", updatedBy: null, updatedAt: null },
      { key: "backup_frequency", value: "daily", updatedBy: null, updatedAt: null },
      { key: "theme_colors", value: JSON.stringify({ teal: "#5A8A90", stone: "#938D7D", amber: "#D69251", background: "#000000", surface: "#FFFFFF" }), updatedBy: null, updatedAt: null },
    ] });
    if (pathname === "/api/admin/site-logo" && route.request().method() === "POST") {
      expect(route.request().headers()["content-type"]).toBe("image/png");
      expect(route.request().method()).toBe("POST");
      logoUploads += 1;
      currentSiteLogoUrl = "https://project.supabase.co/storage/v1/object/public/rewind-profile-media/site/logo?v=1796083200000";
      return route.fulfill({ json: { key: "site_logo_url", value: "site/logo", updatedBy: 900010, updatedAt: "2026-12-01T00:00:00Z" } });
    }
    if (pathname === "/api/admin/site-logo" && route.request().method() === "DELETE") {
      logoResets += 1;
      currentSiteLogoUrl = null;
      return route.fulfill({ json: { key: "site_logo_url", value: "", updatedBy: 900010, updatedAt: "2026-12-01T00:00:00Z" } });
    }
    if (pathname === "/api/admin/settings/site_timezone" && route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { value: string };
      timezoneWrites.push(body.value);
      currentSiteTimezone = body.value;
      return route.fulfill({ json: { key: "site_timezone", value: body.value, updatedBy: 900010, updatedAt: "2026-12-01T00:00:00Z" } });
    }
    if (pathname === "/api/admin/settings/site_font" && route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { value: string };
      fontWrites.push(body.value);
      currentSiteFont = body.value;
      return route.fulfill({ json: { key: "site_font", value: body.value, updatedBy: 900010, updatedAt: "2026-12-01T00:00:00Z" } });
    }
    if (pathname === "/api/admin/settings/backup_frequency" && route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { value: string };
      backupWrites.push(body.value);
      return route.fulfill({ json: { key: "backup_frequency", value: body.value, updatedBy: 900010, updatedAt: "2026-12-01T00:00:00Z" } });
    }
    if (pathname === "/api/admin/settings/theme_colors" && route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { value: string };
      paletteWrites.push(body.value);
      currentPalette = JSON.parse(body.value) as typeof currentPalette;
      return route.fulfill({ json: { key: "theme_colors", value: body.value, updatedBy: 900010, updatedAt: "2026-12-01T00:00:00Z" } });
    }
    const policyMatch = pathname.match(/^\/api\/admin\/settings\/(publication_policy|monthly_review_limit|monthly_list_limit|content_character_limit|catalog_refresh_frequency)$/);
    if (policyMatch && route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { value: string };
      policyWrites.push({ key: policyMatch[1], value: body.value });
      return route.fulfill({ json: { key: policyMatch[1], value: body.value, updatedBy: 900010, updatedAt: "2026-12-01T00:00:00Z" } });
    }
    const baseMatch = pathname.match(/^\/api\/admin\/settings\/(site_name|default_locale|maintenance_mode|journal_enabled)$/);
    if (baseMatch && route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { value: string };
      baseWrites.push({ key: baseMatch[1], value: body.value });
      return route.fulfill({ json: { key: baseMatch[1], value: body.value, updatedBy: 900010, updatedAt: "2026-12-01T00:00:00Z" } });
    }
    return route.fulfill({ json: [] });
  });

  const captureDirectory = resolve(process.cwd(), "../artifacts/visual-audit-20261125/admin-settings-mobile");
  await mkdir(captureDirectory, { recursive: true });

  for (const locale of ["uk", "en"] as const) {
    await page.goto(`/${locale}/admin?view=settings`);
    const section = page.locator('section[aria-labelledby="admin-settings-title"]');
    await expect(section).toHaveAttribute("aria-busy", "false");
    await expect(section.locator("ul input, ul select")).toHaveCount(13);
    const hero = page.locator("main > header");
    await expect(hero.getByRole("heading", { level: 1, name: "Lola James" })).toBeVisible();
    const portrait = hero.locator("img").first();
    await expect(portrait).toHaveAttribute("src", "https://images.example.invalid/lola-james.png");
    await expect.poll(() => portrait.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    const navigation = hero.getByRole("navigation");
    await expect(navigation.getByRole("link")).toHaveCount(2);
    await expect(navigation.getByRole("link").nth(0)).toContainText(locale === "uk" ? "Журнал дій" : "Audit log");
    await expect(navigation.getByRole("link").nth(1)).toContainText(locale === "uk" ? "Налаштування сайту" : "Site settings");
    expect(await hero.boundingBox()).toMatchObject({ y: 0, height: 248 });
    expect(await hero.locator('[class*="avatar"]').boundingBox()).toMatchObject({ x: 16, y: 88, width: 64, height: 64 });
    expect(await navigation.boundingBox()).toMatchObject({ y: 176, height: 44 });
    const sectionBox = await section.boundingBox();
    const titleBox = await section.getByRole("heading", { level: 2 }).boundingBox();
    expect(sectionBox).toMatchObject({ x: 16, y: 280, width: 361 });
    expect(titleBox?.x).toBeCloseTo(32, 0);
    expect(titleBox?.y).toBeCloseTo(297, 0);
    expect((await section.locator("input, select").first().boundingBox())?.y).toBeCloseTo(368, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
    await page.screenshot({ path: resolve(captureDirectory, `admin-settings-${locale}-393x852.png`), fullPage: false });

    const baseValues = [
      [locale === "uk" ? "Назва сайту" : "Site name", "REWIND Demo", "site_name"],
      [locale === "uk" ? "Мова інтерфейсу" : "Interface language", "en", "default_locale"],
      [locale === "uk" ? "Режим обслуговування" : "Maintenance mode", "true", "maintenance_mode"],
      [locale === "uk" ? "Журнал увімкнено" : "Journal enabled", "false", "journal_enabled"],
    ] as const;
    for (const [label, value, key] of baseValues) {
      const control = section.getByLabel(label);
      if (key === "maintenance_mode" || key === "journal_enabled") {
        if (value === "true") await control.check(); else await control.uncheck();
      } else if (key === "default_locale") await control.selectOption(value);
      else await control.fill(value);
      await control.locator("xpath=../..").getByRole("button", { name: locale === "uk" ? "Зберегти" : "Save", exact: true }).click();
      await expect.poll(() => baseWrites.filter(write => write.key === key).length).toBe(locale === "uk" ? 1 : 2);
      expect(baseWrites.filter(write => write.key === key).at(-1)?.value).toBe(value);
    }

    const policy = section.locator("details[class*=policySettings]");
    await expect(policy).toHaveCount(1);
    await expect(policy).not.toHaveAttribute("open", "");
    await policy.locator("summary").click();
    const policyValues = [
      [locale === "uk" ? "Політика публікації" : "Publication policy", "manual", "publication_policy"],
      [locale === "uk" ? "Максимум оглядів на місяць" : "Maximum reviews per month", "25", "monthly_review_limit"],
      [locale === "uk" ? "Максимум власних списків на місяць" : "Maximum custom lists per month", "30", "monthly_list_limit"],
      [locale === "uk" ? "Ліміт символів у тексті" : "Text character limit", "500", "content_character_limit"],
      [locale === "uk" ? "Оновлення каталогу" : "Catalog refresh", "weekly", "catalog_refresh_frequency"],
    ] as const;
    for (const [label, value, key] of policyValues) {
      const control = section.getByLabel(label);
      if (key === "monthly_review_limit" || key === "monthly_list_limit" || key === "content_character_limit") {
        if (key === "monthly_review_limit") {
          await control.fill("0");
          await expect(control.locator("xpath=../..").getByRole("button")).toBeDisabled();
          await expect(control.locator("xpath=../..").getByRole("alert")).toContainText(locale === "uk" ? "Перевір значення" : "Check the value");
        }
        await control.fill(value);
      }
      else await control.selectOption(value);
      const save = control.locator("xpath=../..").getByRole("button", { name: locale === "uk" ? "Зберегти" : "Save", exact: true });
      await save.click();
      await expect.poll(() => policyWrites.filter(write => write.key === key).length).toBe(locale === "uk" ? 1 : 2);
      expect(policyWrites.filter(write => write.key === key).at(-1)?.value).toBe(value);
    }
    const timezoneLabel = locale === "uk" ? "Часовий пояс сайту" : "Site time zone";
    const timezone = section.getByLabel(timezoneLabel);
    await timezone.fill("Mars/Olympus");
    await expect(policy.getByRole("alert")).toContainText(locale === "uk" ? "Перевір значення" : "Check the value");
    await expect(timezone.locator("xpath=../..").getByRole("button")).toBeDisabled();
    await timezone.fill("Europe/London");
    const changeTimeLabel = locale === "uk" ? "Змінити час" : "Change time";
    await expect(timezone.locator("xpath=../..").getByRole("button", { name: changeTimeLabel, exact: true })).toBeVisible();
    await timezone.locator("xpath=../..").getByRole("button", { name: changeTimeLabel, exact: true }).click();
    await expect.poll(() => timezoneWrites.length).toBe(locale === "uk" ? 1 : 2);
    expect(timezoneWrites.at(-1)).toBe("Europe/London");
    await expect(timezone).toHaveValue("Europe/London");
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.siteTimezone)).toBe("Europe/London");
    const logoLabel = locale === "uk" ? "Змінити логотип" : "Change logo";
    await expect(section.getByRole("button", { name: logoLabel })).toBeVisible();
    await section.locator('input[type="file"][aria-label]').setInputFiles(resolve(process.cwd(), "tests/e2e/fixtures/admin-user-profile-figma/lola-james.png"));
    await expect.poll(() => logoUploads).toBe(locale === "uk" ? 1 : 2);
    await expect.poll(() => page.locator("header img[alt=REWIND]").first().getAttribute("src")).toBe(currentSiteLogoUrl);
    await expect.poll(() => page.locator("footer img[alt=REWIND]").first().getAttribute("src")).toBe(currentSiteLogoUrl);
    const restoreLabel = locale === "uk" ? "Повернути стандартний" : "Restore default";
    await section.getByRole("button", { name: restoreLabel }).click();
    await expect.poll(() => logoResets).toBe(locale === "uk" ? 1 : 2);
    await expect.poll(() => page.locator("header img[alt=REWIND]").first().getAttribute("src")).toBe("/logo.png");
    await expect.poll(() => page.locator("footer img[alt=REWIND]").first().getAttribute("src")).toBe("/logo.png");
    const fontLabel = locale === "uk" ? "Шрифт сайту" : "Site font";
    const font = section.getByLabel(fontLabel);
    await expect(font.locator("option")).toHaveCount(2);
    await font.selectOption("sf-pro-display");
    const changeFontLabel = locale === "uk" ? "Змінити шрифт" : "Change font";
    await expect(font.locator("xpath=../..").getByRole("button", { name: changeFontLabel, exact: true })).toBeVisible();
    await font.locator("xpath=../..").getByRole("button", { name: changeFontLabel, exact: true }).click();
    await expect.poll(() => fontWrites.length).toBe(locale === "uk" ? 1 : 2);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.siteFont)).toBe("sf-pro-display");
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain("SF Pro Display");
    const publicationLabel = locale === "uk" ? "Політика публікації" : "Publication policy";
    await expect(section.getByLabel(publicationLabel)).toHaveValue("manual");
    const frequencyLabel = locale === "uk" ? "Частота резервного копіювання" : "Backup frequency";
    const frequency = section.getByLabel(frequencyLabel);
    await expect(frequency).toHaveValue("daily");
    await frequency.selectOption("weekly");
    const saveLabel = locale === "uk" ? "Зберегти" : "Save";
    await frequency.locator("xpath=../..").getByRole("button", { name: saveLabel, exact: true }).click();
    await expect.poll(() => backupWrites.length).toBe(locale === "uk" ? 1 : 2);
    expect(backupWrites.at(-1)).toBe("weekly");
    await expect(frequency).toHaveValue("weekly");

    const palette = section.locator("details[class*=themeColors]");
    await expect(palette).toHaveCount(1);
    await expect(palette).not.toHaveAttribute("open", "");
    await palette.getByText(locale === "uk" ? "Кольорова схема" : "Color scheme", { exact: true }).click();
    const colorInputs = palette.locator('input[type="color"]');
    await expect(colorInputs).toHaveCount(5);
    await expect(colorInputs.nth(0)).toHaveValue("#5a8a90");
    await colorInputs.nth(0).fill("#5b8b91");
    await palette.getByRole("button", { name: locale === "uk" ? "Зберегти кольори" : "Save colors" }).click();
    await expect.poll(() => paletteWrites.length).toBe(locale === "uk" ? 1 : 2);
    expect(JSON.parse(paletteWrites.at(-1)!)).toMatchObject({ teal: "#5B8B91", amber: "#D69251" });
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rewind-brand-teal").trim())).toBe("#5B8B91");
    await colorInputs.nth(0).fill("#000000");
    await expect(palette.getByRole("alert")).toContainText(locale === "uk" ? "Контраст кольору недостатній" : "Color contrast is too low");
    await expect(palette.getByRole("button", { name: locale === "uk" ? "Зберегти кольори" : "Save colors" })).toBeDisabled();
    await palette.getByRole("button", { name: locale === "uk" ? "Скинути кольори" : "Reset colors" }).click();
    await expect(colorInputs.nth(0)).toHaveValue("#5a8a90");
  }

  await page.setViewportSize({ width: 1440, height: 1100 });
  await expect(page.locator('section[aria-labelledby="admin-settings-title"] details[class*=policySettings]')).toHaveAttribute("open", "");
  await expect(page.locator('section[aria-labelledby="admin-settings-title"] details[class*=themeColors]')).toHaveAttribute("open", "");
  await expect(page.locator('section[aria-labelledby="admin-settings-title"] input[type="color"]')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: resolve(captureDirectory, "admin-settings-en-desktop-color-scheme-1440.png"), fullPage: true });
  for (const width of [320, 393, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/uk/admin?view=settings");
    const responsiveSettings = page.locator('section[aria-labelledby="admin-settings-title"]');
    await expect(responsiveSettings).toHaveAttribute("aria-busy", "false");
    const layout = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      main: document.querySelectorAll("main").length,
      heading: document.querySelectorAll("main h1").length,
      overflowNodes: Array.from(document.querySelectorAll("body *")).map(element => {
        const rect = element.getBoundingClientRect();
        return { tag: element.tagName, className: typeof element.className === "string" ? element.className : "", left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width) };
      }).filter(element => element.right > window.innerWidth + 1 || element.left < -1).slice(0, 8),
    }));
    expect(layout.overflowNodes, `Overflowing Admin Settings elements at ${width}px`).toEqual([]);
    expect(layout, `Admin Settings at ${width}px`).toMatchObject({ viewport: width, document: width, main: 1, heading: 1 });
  }
});

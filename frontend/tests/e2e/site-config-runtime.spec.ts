import { expect, test } from "@playwright/test";

const colors = { teal: "#5A8A90", stone: "#938D7D", amber: "#D69251", background: "#000000", surface: "#FFFFFF" };

test("public timezone and font settings change runtime formatting and the local font stack", async ({ page }) => {
  let siteFont = "inter";
  await page.route(/^https?:\/\/[^/]+\/api\//, route => route.fulfill({ json: [] }));
  await page.route("**/api/site/config", route => route.fulfill({ json: {
    defaultLocale: "en", journalEnabled: true, maintenanceMode: false, siteName: "REWIND", themeColors: colors,
    siteTimezone: "Europe/London", get siteFont() { return siteFont; },
    siteLogoUrl: "https://project.supabase.co/storage/v1/object/public/rewind-profile-media/site/logo?v=1796083200000",
  } }));
  await page.goto("/en/about");

  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.siteTimezone)).toBe("Europe/London");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.siteFont)).toBe("inter");
  await expect(page.locator("header img[alt=REWIND]").first()).toHaveAttribute("src", "https://project.supabase.co/storage/v1/object/public/rewind-profile-media/site/logo?v=1796083200000");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain("Inter");
  const formatted = await page.evaluate(async () => {
    const { formatDateTime } = await import("/src/i18n.ts");
    return formatDateTime("2026-01-31T23:00:00.000Z", "en");
  });
  expect(formatted).toBe("Jan 31, 2026, 11:00 PM");
  const formattedUk = await page.evaluate(async () => {
    const { formatDateTime, formatJournalDate } = await import("/src/i18n.ts");
    return { time: formatDateTime("2026-01-31T23:00:00.000Z", "uk"), dateOnly: formatJournalDate("2026-01-31T23:00:00.000Z", "en") };
  });
  expect(formattedUk.time).toContain("23:00");
  expect(formattedUk.time).toContain("31");
  expect(formattedUk.time).not.toContain("1 лют");
  expect(formattedUk.dateOnly).toBe("Jan 31, 2026");

  siteFont = "sf-pro-display";
  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.siteFont)).toBe("sf-pro-display");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain("SF Pro Display");
});

test("malformed public timezone and font settings fall back to safe local defaults", async ({ page }) => {
  await page.route(/^https?:\/\/[^/]+\/api\//, route => route.fulfill({ json: [] }));
  await page.route("**/api/site/config", route => route.fulfill({ json: {
    defaultLocale: "en", journalEnabled: true, maintenanceMode: false, siteName: "REWIND", themeColors: colors,
    siteTimezone: "invalid/zone", siteFont: "url(https://attacker.invalid/font)",
    siteLogoUrl: "https://attacker.invalid/logo.png",
  } }));
  await page.goto("/en/about");

  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.siteTimezone)).toBe("Europe/Kyiv");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.siteFont)).toBe("sf-pro-display");
  const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(font).toContain("SF Pro Display");
  expect(font).not.toContain("attacker.invalid");
  await expect.poll(() => page.locator("header img[alt=REWIND]").first().getAttribute("src")).toContain("/logo.png");
  const parsed = await page.evaluate(async () => {
    const { parseSiteLogoUrl } = await import("/src/api/site.api.ts");
    return {
      valid: parseSiteLogoUrl("https://project.supabase.co/storage/v1/object/public/rewind-profile-media/site/logo?v=123"),
      local: parseSiteLogoUrl("http://127.0.0.1:54321/storage/v1/object/public/rewind-profile-media/site/logo?v=123"),
      external: parseSiteLogoUrl("https://attacker.invalid/logo.png"),
      duplicateVersion: parseSiteLogoUrl("https://project.supabase.co/storage/v1/object/public/rewind-profile-media/site/logo?v=1&v=2"),
    };
  });
  expect(parsed.valid).toContain("/site/logo?v=123");
  expect(parsed.local).toContain("127.0.0.1:54321/storage/v1/object/public/rewind-profile-media/site/logo");
  expect(parsed.external).toBeNull();
  expect(parsed.duplicateVersion).toBeNull();
});

import { expect, test } from "@playwright/test";

const customColors = {
  teal: "#5B8B91",
  stone: "#948E7E",
  amber: "#D79352",
  background: "#010101",
  surface: "#FEFEFE",
};

test("public theme colors are applied to the root CSS variables and refreshed atomically", async ({ page }) => {
  let palette: unknown = customColors;
  await page.route(/^https?:\/\/[^/]+\/api\//, route => route.fulfill({ json: [] }));
  await page.route("**/api/site/config", route => route.fulfill({ json: {
    defaultLocale: "uk", journalEnabled: true, maintenanceMode: false, siteName: "REWIND", themeColors: palette,
  } }));
  await page.goto("/uk");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rewind-brand-teal").trim())).toBe(customColors.teal);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rewind-brand-stone").trim())).toBe(customColors.stone);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rewind-brand-amber").trim())).toBe(customColors.amber);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rewind-black").trim())).toBe(customColors.background);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rewind-paper").trim())).toBe(customColors.surface);

  palette = { ...customColors, teal: "red" };
  await page.reload();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rewind-brand-teal").trim())).toBe("#5A8A90");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rewind-brand-amber").trim())).toBe("#D69251");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rewind-black").trim())).toBe("#000000");
});

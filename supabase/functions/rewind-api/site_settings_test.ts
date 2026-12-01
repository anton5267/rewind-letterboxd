import { countContentCodePoints, parseSitePolicySetting } from "./site_settings.ts";

Deno.test("site policy settings accept documented values and normalize numeric limits", () => {
  const valid = [
    ["site_timezone", " Europe/Kyiv ", "Europe/Kyiv"],
    ["site_font", "inter", "inter"],
    ["publication_policy", "manual", "manual"],
    ["monthly_review_limit", "001", "1"],
    ["monthly_list_limit", "999", "999"],
    ["content_character_limit", "500", "500"],
    ["catalog_refresh_frequency", "weekly", "weekly"],
  ] as const;
  for (const [key, value, expected] of valid) {
    if (parseSitePolicySetting(key, value) !== expected) {
      throw new Error(`${key} did not normalize to ${expected}`);
    }
  }
});

Deno.test("site policy settings reject values outside their allowlists and bounds", () => {
  const invalid = [
    ["site_timezone", "Mars/Olympus"],
    ["site_font", "https://example.invalid/font.css"],
    ["publication_policy", "publish-everything"],
    ["monthly_review_limit", "0"],
    ["monthly_list_limit", "1000"],
    ["content_character_limit", "1.5"],
    ["catalog_refresh_frequency", "hourly"],
  ] as const;
  for (const [key, value] of invalid) {
    if (parseSitePolicySetting(key, value) !== null) {
      throw new Error(`${key} unexpectedly accepted ${value}`);
    }
  }
});

Deno.test("content character counts use Unicode code points rather than UTF-16 units", () => {
  if (countContentCodePoints("A🎬é") !== 3) {
    throw new Error("Unicode code point count should treat the emoji as one character");
  }
});

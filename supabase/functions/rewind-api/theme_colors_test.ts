import { DEFAULT_THEME_COLORS, parseThemeColors } from "./theme_colors.ts";

Deno.test("theme colors expose the shipped Figma defaults", () => {
  if (JSON.stringify(DEFAULT_THEME_COLORS) !== JSON.stringify({
    teal: "#5A8A90", stone: "#938D7D", amber: "#D69251", background: "#000000", surface: "#FFFFFF",
  })) throw new Error(`Unexpected theme defaults: ${JSON.stringify(DEFAULT_THEME_COLORS)}`);
  if (JSON.stringify(parseThemeColors(DEFAULT_THEME_COLORS)) !== JSON.stringify(DEFAULT_THEME_COLORS)) {
    throw new Error("The shipped palette should pass its own contrast policy");
  }
});

Deno.test("theme colors accept JSON and canonicalize hex values", () => {
  const parsed = parseThemeColors(JSON.stringify({
    teal: " #5a8a90 ", stone: "#938d7d", amber: "#d69251", background: "#000000", surface: "#ffffff",
  }));
  if (JSON.stringify(parsed) !== JSON.stringify(DEFAULT_THEME_COLORS)) {
    throw new Error(`Palette was not normalized: ${JSON.stringify(parsed)}`);
  }
});

Deno.test("theme colors reject malformed, partial, extra-key, and low-contrast palettes", () => {
  const invalid = [
    "not json",
    { teal: "#5A8A90" },
    { ...DEFAULT_THEME_COLORS, injected: "#FFFFFF" },
    { ...DEFAULT_THEME_COLORS, teal: "red" },
    { ...DEFAULT_THEME_COLORS, background: "#777777" },
    { ...DEFAULT_THEME_COLORS, surface: "#777777" },
    { ...DEFAULT_THEME_COLORS, amber: "#222222" },
  ];
  for (const value of invalid) {
    if (parseThemeColors(value) !== null) throw new Error(`Invalid palette was accepted: ${JSON.stringify(value)}`);
  }
});

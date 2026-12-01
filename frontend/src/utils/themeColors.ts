export type ThemeColors = {
  teal: string;
  stone: string;
  amber: string;
  background: string;
  surface: string;
};

export const DEFAULT_THEME_COLORS: ThemeColors = {
  teal: "#5A8A90",
  stone: "#938D7D",
  amber: "#D69251",
  background: "#000000",
  surface: "#FFFFFF",
};

const keys = ["teal", "stone", "amber", "background", "surface"] as const;
const darkInk = "#1A1E1F";
const darkSurface = "#1F1F1F";

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

export function normalizeThemeColorValues(value: unknown): ThemeColors | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const actualKeys = Object.keys(record).sort();
  const expectedKeys = [...keys].sort();
  if (actualKeys.length !== expectedKeys.length || actualKeys.some((key, index) => key !== expectedKeys[index])) return null;
  if (!keys.every(key => typeof record[key] === "string" && /^\s*#[\da-fA-F]{6}\s*$/.test(record[key] as string))) return null;
  return Object.fromEntries(keys.map(key => [key, (record[key] as string).trim().toUpperCase()])) as ThemeColors;
}

export function parseThemeColors(value: unknown): ThemeColors | null {
  let candidate = value;
  if (typeof value === "string") {
    try { candidate = JSON.parse(value); } catch { return null; }
  }
  const colors = normalizeThemeColorValues(candidate);
  if (!colors) return null;
  if (contrast(colors.background, "#FFFFFF") < 16 || contrast(colors.surface, darkInk) < 16
    || keys.slice(0, 3).some(key => contrast(colors[key], darkSurface) < contrast(DEFAULT_THEME_COLORS[key], darkSurface))) return null;
  return colors;
}

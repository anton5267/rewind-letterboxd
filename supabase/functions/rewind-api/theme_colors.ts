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

const COLOR_KEYS = ["teal", "stone", "amber", "background", "surface"] as const;
const DARK_SURFACE = "#1F1F1F";
const DARK_INK = "#1A1E1F";

function luminance(hex: string): number {
  const channels = [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(first: string, second: string): number {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function validColors(value: unknown): value is Record<(typeof COLOR_KEYS)[number], string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (keys.length !== COLOR_KEYS.length || keys.some((key, index) => key !== [...COLOR_KEYS].sort()[index])) return false;
  return COLOR_KEYS.every(key => typeof record[key] === "string" && /^\s*#[\da-fA-F]{6}\s*$/.test(record[key] as string));
}

export function parseThemeColors(value: unknown): ThemeColors | null {
  let candidate = value;
  if (typeof value === "string") {
    try { candidate = JSON.parse(value); } catch { return null; }
  }
  if (!validColors(candidate)) return null;
  const normalized = Object.fromEntries(COLOR_KEYS.map(key => [key, candidate[key].trim().toUpperCase()])) as ThemeColors;
  if (contrast(normalized.background, "#FFFFFF") < 16
    || contrast(normalized.surface, DARK_INK) < 16
    || COLOR_KEYS.slice(0, 3).some(key => contrast(normalized[key], DARK_SURFACE) < contrast(DEFAULT_THEME_COLORS[key], DARK_SURFACE))) {
    return null;
  }
  return normalized;
}

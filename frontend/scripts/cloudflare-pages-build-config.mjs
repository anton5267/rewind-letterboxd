const CLOUDFLARE_PAGES_SITE_URL = "https://rewind-site-preview.pages.dev/";

export function addCloudflareStartupCacheHeaders(headers, html) {
  const assets = new Set(Array.from(
    html.matchAll(/\b(?:src|href)="(\/assets\/[\w-]+-[\w-]{8}\.(?:js|css))"/g),
    match => match[1],
  ));
  if (!assets.size) return headers;

  const rules = Array.from(assets, asset => `${asset}\n  Cache-Control: public, max-age=31536000, immutable`);
  return `${headers.trimEnd()}\n\n# Vite changes these URLs when their contents change.\n${rules.join("\n\n")}\n`;
}

export function createCloudflareCatalogBuildEnvironment(env) {
  const apiBaseUrl = env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "");
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!apiBaseUrl || !publishableKey) {
    throw new Error("VITE_API_BASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required for the Cloudflare catalog build.");
  }

  return {
    PUBLIC_CATALOG_API_BASE_URL: apiBaseUrl,
    PUBLIC_SITE_URL: CLOUDFLARE_PAGES_SITE_URL,
    SUPABASE_PUBLISHABLE_KEY: publishableKey,
  };
}

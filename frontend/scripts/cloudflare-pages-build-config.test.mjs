import assert from "node:assert/strict";
import test from "node:test";

import * as pages from "./cloudflare-pages-build-config.mjs";

const { createCloudflareCatalogBuildEnvironment } = pages;

test("Cloudflare caches only versioned startup files linked by the build", () => {
  const headers = "/*\n  X-Frame-Options: DENY\n";
  const html = `<link rel="icon" href="/favicon.svg">
    <script type="module" src="/assets/index-A3b4Cd56.js"></script>
    <link rel="modulepreload" href="/assets/vendor-E7fgHi89.js">
    <link rel="preload" href="/assets/vendor-E7fgHi89.js">
    <link rel="stylesheet" href="/assets/index-X1y2Za34.css">
    <script src="/assets/unversioned.js"></script>`;

  assert.equal(pages.addCloudflareStartupCacheHeaders(headers, html), `${headers}
# Vite changes these URLs when their contents change.
/assets/index-A3b4Cd56.js
  Cache-Control: public, max-age=31536000, immutable

/assets/vendor-E7fgHi89.js
  Cache-Control: public, max-age=31536000, immutable

/assets/index-X1y2Za34.css
  Cache-Control: public, max-age=31536000, immutable
`);
});

test("Cloudflare catalog metadata uses the stable project URL, not a deployment URL", () => {
  const env = createCloudflareCatalogBuildEnvironment({
    CF_PAGES_URL: "https://822a3d74.rewind-site-preview.pages.dev",
    VITE_API_BASE_URL: "https://cuirmicbzspomijgkkwo.supabase.co/functions/v1/rewind-api/api",
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  });

  assert.equal(env.PUBLIC_SITE_URL, "https://rewind-site-preview.pages.dev/");
  assert.equal(env.PUBLIC_CATALOG_API_BASE_URL, "https://cuirmicbzspomijgkkwo.supabase.co/functions/v1/rewind-api/api");
  assert.equal(env.SUPABASE_PUBLISHABLE_KEY, "sb_publishable_test");
});

test("Cloudflare catalog build rejects missing public API configuration", () => {
  assert.throws(
    () => createCloudflareCatalogBuildEnvironment({}),
    /VITE_API_BASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required/,
  );
});

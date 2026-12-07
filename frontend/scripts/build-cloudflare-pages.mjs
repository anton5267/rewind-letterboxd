import path from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { addCloudflareStartupCacheHeaders, createCloudflareCatalogBuildEnvironment } from "./cloudflare-pages-build-config.mjs";
import { localizedDynamicPrefixes } from "./tmdb-share-worker.mjs";

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoDir = path.dirname(frontendDir);
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const catalogBuildEnvironment = createCloudflareCatalogBuildEnvironment(process.env);

function run(command, args, { cwd = repoDir, env = process.env } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} exited with status ${result.status}.`);
}

run(npmCommand, ["ci", "--prefix", "frontend"]);
run(npmCommand, ["run", "verify:build", "--prefix", "frontend"]);
run("node", ["frontend/scripts/prerender-public-catalog-routes.mjs"], {
  env: { ...process.env, ...catalogBuildEnvironment },
});
run("node", ["frontend/scripts/verify-language-root-routes.mjs"]);

const distDir = path.join(frontendDir, "dist");
// Folder 404s keep missing static files out of the Pages SPA fallback.
for (const name of ["assets", "fontawesome", "fonts", "images"]) {
  const directory = path.join(distDir, name);
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, "404.html"), '<!doctype html><html lang="en"><meta charset="utf-8"><title>File not found</title><p>File not found</p></html>\n');
}
const headersPath = path.join(distDir, "_headers");
const headers = readFileSync(headersPath, "utf8");
const index = readFileSync(path.join(distDir, "index.html"), "utf8");
const languages = ["uk", "en"];
for (const language of languages) {
  writeFileSync(path.join(distDir, language, "404.html"), index.replace(/<html\s+lang="[^"]*"/i, `<html lang="${language}"`));
}
writeFileSync(headersPath, addCloudflareStartupCacheHeaders(headers, index));

// Pages static header rules do not cover responses returned by Functions.
const globalHeaders = headers.match(/^\/\*\r?\n((?:[ \t]+[^\r\n]+\r?\n?)*)/m)?.[1];
if (!globalHeaders) throw new Error("Missing global Cloudflare response headers.");
const workerConfig = {
  apiBase: catalogBuildEnvironment.PUBLIC_CATALOG_API_BASE_URL,
  site: catalogBuildEnvironment.PUBLIC_SITE_URL,
  publishableKey: catalogBuildEnvironment.SUPABASE_PUBLISHABLE_KEY,
  headers: Object.fromEntries(globalHeaders.trim().split(/\r?\n/).map(line => {
    const separator = line.indexOf(":");
    return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
  })),
};
const worker = readFileSync(new URL("./tmdb-share-worker.mjs", import.meta.url), "utf8");
writeFileSync(path.join(distDir, "_worker.js"), `${worker}\nexport default createTmdbShareWorker(${JSON.stringify(workerConfig)});\n`);
writeFileSync(path.join(distDir, "_routes.json"), JSON.stringify({
  version: 1,
  include: languages.flatMap(language => localizedDynamicPrefixes.map(prefix => `/${language}/${prefix}/*`)),
  exclude: [],
}));

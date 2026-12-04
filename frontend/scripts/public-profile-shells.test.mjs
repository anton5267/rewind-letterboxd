import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

async function generateFixture(t, { directoryUnavailable = false } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), "rewind-profile-shells-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scripts = path.join(root, "scripts");
  const dist = path.join(root, "dist");
  await Promise.all([mkdir(scripts), mkdir(dist)]);
  const scriptNames = [
    "prerender-public-catalog-routes.mjs",
    "public-catalog-fetch.mjs",
    "public-writer-routes.mjs",
  ];
  await Promise.all(scriptNames.map(name =>
    copyFile(new URL(name, import.meta.url), path.join(scripts, name))));
  await writeFile(path.join(dist, "index.html"), '<html lang="uk"><head><title>REWIND</title></head><body></body></html>');

  const fixture = `
    globalThis.fetch = async (target) => {
      const { pathname, searchParams } = new URL(target);
      if (pathname.endsWith("/users/directory")) {
        if (${directoryUnavailable}) return new Response(null, { status: 403 });
        const page = Number(searchParams.get("page"));
        return Response.json({
          content: [{ id: [27, 38][page], username: "private-fixture-marker", displayName: "Do Not Copy Me" }],
          totalElements: 2,
          totalPages: 2,
        });
      }
      return Response.json({ content: [], totalElements: 0, totalPages: 0 });
    };
    await import(process.argv[1]);
  `;
  execFileSync(process.execPath, ["--input-type=module", "-e", fixture, pathToFileURL(path.join(scripts, scriptNames[0])).href], {
    env: {
      ...process.env,
      PUBLIC_CATALOG_API_BASE_URL: "https://api.example.invalid/api",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      PUBLIC_SITE_URL: "https://example.invalid/rewind-letterboxd/",
    },
  });
  return dist;
}

test("generates localized noindex shells for every public member page", async t => {
  const dist = await generateFixture(t);
  const sitemap = await readFile(path.join(dist, "sitemap.xml"), "utf8");
  for (const language of ["uk", "en"]) {
    for (const id of [27, 38]) {
      const route = `${language}/users/${id}/`;
      const html = await readFile(path.join(dist, route, "index.html"), "utf8");
      assert(html.includes(`<html lang="${language}">`));
      assert(html.includes(`<link rel="canonical" href="https://example.invalid/rewind-letterboxd/${route}" />`));
      assert(html.includes('<meta name="robots" content="noindex,nofollow" />'));
      assert.doesNotMatch(html, /private-fixture-marker|Do Not Copy Me/);
      assert(!sitemap.includes(`/${route}</loc>`));
    }
    await assert.rejects(readFile(path.join(dist, language, "users", "99", "index.html")), { code: "ENOENT" });
  }
});

test("a directory failure still produces the public catalogue shells", async t => {
  const dist = await generateFixture(t, { directoryUnavailable: true });
  assert.match(await readFile(path.join(dist, "en", "community", "index.html"), "utf8"), /Community/);
  await assert.rejects(readFile(path.join(dist, "en", "users", "27", "index.html")), { code: "ENOENT" });
});

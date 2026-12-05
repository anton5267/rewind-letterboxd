import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

async function generateFixture(t, { directoryUnavailable = false } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), "rewind-community-shells-"));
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
      if (pathname.endsWith("/lists/public")) {
        return Response.json({ content: [{ id: 17, name: "Do Not Copy Me" }], totalElements: 1, totalPages: 1 });
      }
      if (pathname.endsWith("/reviews/recent")) {
        if (searchParams.get("size") !== "20") return new Response(null, { status: 400 });
        return Response.json({ content: [{ id: 42, content: "Do Not Copy Me" }], totalElements: 1, totalPages: 1 });
      }
      if (pathname.endsWith("/journal/articles")) {
        return Response.json({ content: [
          { id: 15, slug: "класика-кіно", title: "Do Not Copy Me" },
          { id: 16, slug: "../rewind-fixture-outside-journal", title: "Do Not Copy Me" },
          { id: 17, slug: "index.html", title: "Do Not Copy Me" },
        ], totalElements: 3, totalPages: 1 });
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

test("sitemap labels reciprocal language alternatives under the configured site path", async t => {
  const dist = await generateFixture(t);
  const sitemap = await readFile(path.join(dist, "sitemap.xml"), "utf8");
  assert.match(sitemap, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);
  const entries = [...sitemap.matchAll(/<url><loc>([^<]+)<\/loc>(.*?)<\/url>/gs)];
  assert(entries.length > 0);
  const base = "https://example.invalid/rewind-letterboxd/";
  const locations = new Set(entries.map(([, location]) => location));
  assert.equal(locations.size, entries.length);
  for (const [, location, alternatives] of entries) {
    assert(location.startsWith(base));
    const route = location.slice(base.length);
    assert.match(route, /^(uk|en)\//);
    for (const language of ["uk", "en"]) {
      const alternate = base + route.replace(/^(uk|en)\//, `${language}/`);
      assert(locations.has(alternate), alternate);
      assert(alternatives.includes(`<xhtml:link rel="alternate" hreflang="${language}" href="${alternate}" />`), location);
    }
  }
});

test("generates generic, localized shells for published content alongside profiles", async t => {
  const dist = await generateFixture(t, { directoryUnavailable: true });
  const sitemap = await readFile(path.join(dist, "sitemap.xml"), "utf8");
  for (const language of ["uk", "en"]) {
    for (const parts of [["lists", "public", "17"], ["reviews", "42"], ["journal", "класика-кіно"]]) {
      const html = await readFile(path.join(dist, language, ...parts, "index.html"), "utf8");
      const url = `https://example.invalid/rewind-letterboxd/${language}/${parts.map(encodeURIComponent).join("/")}/`;
      assert(html.includes(`<html lang="${language}">`));
      assert(html.includes(`<link rel="canonical" href="${url}" />`));
      assert(html.includes('<meta name="robots" content="noindex,nofollow" />'));
      assert.doesNotMatch(html, /Do Not Copy Me/);
      assert(!sitemap.includes(url));
    }
    await assert.rejects(readFile(path.join(dist, language, "rewind-fixture-outside-journal", "index.html")), { code: "ENOENT" });
    await assert.rejects(readFile(path.join(dist, language, "lists", "public", "99", "index.html")), { code: "ENOENT" });
  }
});

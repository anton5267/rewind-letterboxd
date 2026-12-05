import assert from "node:assert/strict";
import test from "node:test";
import { createTmdbShareWorker } from "./tmdb-share-worker.mjs";

const shell = '<html lang="en"><head><title>Rewind</title></head><body><div id="root"></div></body></html>';
const site = "https://rewind.example/";
const config = {
  apiBase: "https://api.example/api",
  site,
  publishableKey: "test-key",
  headers: { "X-Frame-Options": "DENY" },
};
const assets = { ASSETS: { fetch: async () => new Response(shell, { headers: { "Content-Type": "text/html" } }) } };

test("adds escaped localized metadata to the original app shell", async () => {
  const worker = createTmdbShareWorker(config, async (url, options) => {
    assert.equal(url, "https://api.example/api/tmdb/movies/872585?language=uk");
    assert.equal(options.headers.apikey, "test-key");
    return Response.json({
      tmdbId: 872585, title: 'Оппенгеймер & "<film>"', overview: "Історія",
      posterUrl: "https://image.tmdb.org/t/p/w500/poster.jpg",
    });
  });
  const response = await worker.fetch(new Request(site + "uk/films/tmdb/872585?ref=x"), assets);
  const html = await response.text();
  assert.equal(response.headers.get("X-Frame-Options"), "DENY");
  assert.match(html, /<html lang="uk">/);
  assert.match(html, /og:title" content="Оппенгеймер &amp; &quot;&lt;film&gt;&quot; \| REWIND"/);
  assert.match(html, /og:url" content="https:\/\/rewind.example\/uk\/films\/tmdb\/872585\/"/);
  assert.match(html, /og:image" content="https:\/\/image.tmdb.org\/t\/p\/w500\/poster.jpg"/);
  assert.match(html, /<div id="root">/);
});

test("preserves the app when the API fails and skips unrelated routes", async () => {
  let requests = 0;
  const worker = createTmdbShareWorker(config, async () => {
    requests += 1;
    return new Response(null, { status: 503 });
  });
  for (const route of ["en/films/36/", "en/films/tmdb/872585/"]) {
    const response = await worker.fetch(new Request(site + route), assets);
    assert.equal(await response.text(), shell);
  }
  assert.equal(requests, 1);
});

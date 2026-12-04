import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchPublicCatalog } from "./public-catalog-fetch.mjs";

const api = "https://catalog.example";
const resource = "/movies/search?page=0";
const key = "test-publishable-key";

test("retries a connection timeout and an upstream HTTP error with a fresh request deadline", async context => {
  const signals = [];
  const timeout = new TypeError("fetch failed", { cause: Object.assign(new Error("Connect timeout"), { code: "UND_ERR_CONNECT_TIMEOUT" }) });
  const upstreamError = new Response(null, { status: 503 });
  const payload = { content: [{ id: 1 }] };
  const fetchMock = context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, api + resource);
    assert.equal(options.headers.apikey, key);
    signals.push(options.signal);
    if (signals.length === 1) throw timeout;
    if (signals.length === 2) return upstreamError;
    return Response.json(payload);
  });

  assert.deepEqual(await fetchPublicCatalog(api, resource, key), payload);
  assert.equal(fetchMock.mock.callCount(), 3);
  assert.equal(new Set(signals).size, 3);
});

test("fails immediately on a non-retryable response", async context => {
  const fetchMock = context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 401 }));

  await assert.rejects(fetchPublicCatalog(api, resource, key), /failed \(401\).*movies\/search/);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("reports the endpoint and final failure when retries are exhausted", async context => {
  const fetchMock = context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 502 }));

  await assert.rejects(fetchPublicCatalog(api, resource, key), /failed \(502\).*movies\/search/);
  assert.equal(fetchMock.mock.callCount(), 3);
});

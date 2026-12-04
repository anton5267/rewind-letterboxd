import { performance } from "node:perf_hooks";

const api = new URL(process.argv[2] ?? "http://127.0.0.1:8000/functions/v1/rewind-api/api");
if (api.protocol !== "http:" || api.hostname !== "127.0.0.1" || !api.port
    || api.pathname !== "/functions/v1/rewind-api/api" || api.search || api.hash
    || api.username || api.password) {
  throw new Error("Expected the local Edge catalogue verifier endpoint on 127.0.0.1.");
}

const routes = [
  { path: "/movies/search?sort=newest&page=0&size=12", valid: body => body.content?.length === 12 },
  { path: "/movies/search?genreId=1&sort=rating_desc&page=0&size=6", valid: body => body.content?.length === 6 && body.totalElements === 30 },
  { path: "/movies/33/details", valid: body => body.title === "Send Help" && body.actors?.length === 8 },
  { path: "/genres", valid: body => Array.isArray(body) && body.length === 17 },
  { path: "/actors/286?sort=title", valid: body => body.films?.[0]?.id === 33 },
];

async function check(route) {
  const start = performance.now();
  const response = await fetch(`${api.href}${route.path}`, {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status !== 200) {
    throw new Error(`${route.path} returned HTTP ${response.status}.`);
  }
  if (!route.valid(await response.json())) {
    throw new Error(`${route.path} returned unexpected catalogue data.`);
  }
  return performance.now() - start;
}

for (const route of routes) await check(route);

// Every phase exercises the same mix. A worker starts a new read only when
// its previous response has been consumed and checked.
const requests = 240;
for (const concurrency of [1, 8, 24, 48]) {
  const start = performance.now();
  let nextRequest = 0;
  const times = [];
  const failures = [];

  async function worker() {
    while (nextRequest < requests && failures.length === 0) {
      const route = routes[nextRequest++ % routes.length];
      try {
        times.push(await check(route));
      } catch (error) {
        failures.push(String(error));
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  times.sort((left, right) => left - right);
  const elapsedSeconds = (performance.now() - start) / 1000;
  console.log(JSON.stringify({
    concurrency,
    requests: nextRequest,
    errors: failures.length,
    requestsPerSecond: Math.round(times.length / elapsedSeconds),
    p50Ms: Math.round(times[Math.ceil(times.length * 0.50) - 1]) || 0,
    p95Ms: Math.round(times[Math.ceil(times.length * 0.95) - 1]) || 0,
    maxMs: Math.round(times.at(-1)) || 0,
  }));
  if (failures.length) throw new Error(failures[0]);
}

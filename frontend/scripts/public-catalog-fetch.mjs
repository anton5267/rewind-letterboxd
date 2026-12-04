import { setTimeout as delay } from "node:timers/promises";

const retryDelays = [250, 1000];
const transientStatuses = new Set([408, 500, 502, 503, 504]);
const transientNetworkCodes = new Set([
  "ECONNREFUSED", "ECONNRESET", "EAI_AGAIN", "ETIMEDOUT",
  "UND_ERR_BODY_TIMEOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_SOCKET",
]);

export async function fetchPublicCatalog(apiBaseUrl, resource, publishableKey) {
  for (let attempt = 0; ; attempt += 1) {
    if (attempt > 0) await delay(retryDelays[attempt - 1]);
    const canRetry = attempt < retryDelays.length;
    let response;
    try {
      response = await fetch(`${apiBaseUrl}${resource}`, {
        headers: { apikey: publishableKey },
        signal: AbortSignal.timeout(20000),
      });
      if (response.ok) return await response.json();
    } catch (error) {
      if (canRetry && (error.name === "TimeoutError" || transientNetworkCodes.has(error.cause?.code))) continue;
      throw new Error(`Public catalog build request failed: ${resource}`, { cause: error });
    }

    if (!canRetry || !transientStatuses.has(response.status)) {
      throw new Error(`Public catalog build request failed (${response.status}): ${resource}`);
    }
    await response.body?.cancel().catch(() => {});
  }
}

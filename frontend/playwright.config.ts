import { defineConfig, devices } from "@playwright/test";
import { loadEnv } from "vite";

const localHosts = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const isLocalHost = (host: string) => localHosts.has(host) || host.endsWith(".localhost");
const e2eBaseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
const useWebKit = process.env.E2E_BROWSER === "webkit";
const localEnv = loadEnv("development", process.cwd(), "VITE_");
const configuredApiTarget = process.env.VITE_API_PROXY_TARGET
  ?? localEnv.VITE_API_PROXY_TARGET
  ?? "http://127.0.0.1:8081";
const configuredApiBase = process.env.VITE_API_BASE_URL ?? localEnv.VITE_API_BASE_URL ?? "/api";
const e2eHost = new URL(e2eBaseURL).hostname;
const apiHost = new URL(configuredApiTarget).hostname;
const apiBaseHost = new URL(configuredApiBase, e2eBaseURL).hostname;
const supabaseUrl = process.env.VITE_SUPABASE_URL ?? localEnv.VITE_SUPABASE_URL ?? "https://cuirmicbzspomijgkkwo.supabase.co";
const supabaseHost = new URL(supabaseUrl).hostname;
const hostedAuthEnabled = (process.env.VITE_SUPABASE_AUTH_ENABLED ?? localEnv.VITE_SUPABASE_AUTH_ENABLED) === "true";
const remoteServices = [
  !isLocalHost(apiBaseHost) ? `browser API "${apiBaseHost}"` : null,
  !isLocalHost(apiHost) ? `API proxy "${apiHost}"` : null,
  hostedAuthEnabled && !isLocalHost(supabaseHost) ? `hosted Auth "${supabaseHost}"` : null,
].filter((service): service is string => service !== null);

if (isLocalHost(e2eHost) && remoteServices.length > 0 && process.env.REWIND_ALLOW_REMOTE_E2E_SERVICES !== "true") {
  throw new Error(
    `Refusing local Playwright run because it targets remote services through ${remoteServices.join(" and ")}. `
    + "Use disposable/local API and Supabase Auth URLs, or explicitly opt in with REWIND_ALLOW_REMOTE_E2E_SERVICES=true.",
  );
}

export default defineConfig({
  webServer: process.env.E2E_EDGE_LIST_TAG ? {
    command: "npm run dev -- --host 127.0.0.1 --port 5176 --strictPort",
    url: "http://127.0.0.1:5176",
    reuseExistingServer: false,
  } : undefined,
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    ...devices[useWebKit ? "Desktop Safari" : "Desktop Chrome"],
    launchOptions: useWebKit ? {} : { channel: process.env.E2E_BROWSER_CHANNEL ?? "chrome" },
  },
});

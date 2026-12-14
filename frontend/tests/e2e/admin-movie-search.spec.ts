import { expect, test } from "@playwright/test";
import { seedHostedAuthSession } from "./fixtures/hosted-auth";

const locales = {
  uk: { email: "Електронна пошта", password: "Пароль", signIn: "Увійти", database: "База фільмів", searchRegion: "Пошук фільму в каталозі", search: "Пошук", clear: "Очистити пошук", results: "Фільми каталогу", empty: "Фільмів не знайдено." },
  en: { email: "Email", password: "Password", signIn: "Log in", database: "Film database", searchRegion: "Search films in the catalog", search: "Search", clear: "Clear search", results: "Catalog films", empty: "No films found." },
} as const;

for (const [locale, text] of Object.entries(locales) as [keyof typeof locales, (typeof locales)[keyof typeof locales]][]) {
  for (const width of [393, 1440]) {
    const isolated = Boolean(process.env.E2E_EDGE_LIST_TAG);
    test(`${isolated ? "isolated Edge " : ""}Admin Movies server search ${locale} at ${width}px`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height: 900 });
      if (isolated) {
        expect(baseURL).toBe("http://127.0.0.1:5176");
        expect(process.env.VITE_SUPABASE_URL).toBe(baseURL);
        expect(process.env.VITE_API_BASE_URL).toBe("/api");
        expect(process.env.VITE_API_PROXY_TARGET).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/functions\/v1\/rewind-api$/);
        await seedHostedAuthSession(page.context(), "admin-token", {
          id: "33333333-3333-4333-8333-333333333333", email: "admin@example.invalid",
        });
      } else {
        const email = process.env.E2E_ADMIN_EMAIL;
        const password = process.env.E2E_ADMIN_PASSWORD;
        test.skip(!email || !password, "Run scripts/verify-admin-browser.ps1 for the disposable ADMIN fixture.");
        await page.goto(`/${locale}/login`);
        await page.getByLabel(text.email).fill(email!);
        await page.getByLabel(text.password, { exact: true }).fill(password!);
        await page.getByRole("button", { name: text.signIn }).click();
        await expect(page).toHaveURL(new RegExp(`/${locale}/films$`));
      }

      await page.goto(`/${locale}/admin?view=movies`);
      const section = page.getByRole("region", { name: text.database });
      const results = section.getByRole("list", { name: text.results });
      await expect(results.getByRole("listitem")).toHaveCount(6);
      const firstTitle = (await results.locator("h3").first().innerText()).trim();

      const search = section.getByRole("search", { name: text.searchRegion });
      const query = search.getByLabel(text.searchRegion);
      const submit = search.getByRole("button", { name: text.search, exact: true });
      await query.click();
      const initialX = (await submit.boundingBox())!.x;
      await query.fill(firstTitle);
      await expect(search.getByRole("button", { name: text.clear, exact: true })).toBeVisible();
      if (width === 1440) expect((await submit.boundingBox())!.x).toBeCloseTo(initialX, 0);
      await submit.click();
      await expect(results.getByRole("listitem")).toHaveCount(1);
      await expect(results.getByRole("heading", { name: firstTitle, exact: true })).toBeVisible();

      await query.fill("No matching Rewind film 928374");
      await submit.click();
      await expect(section.getByText(text.empty, { exact: true })).toBeVisible();

      await search.getByRole("button", { name: text.clear, exact: true }).click();
      await expect(results.getByRole("listitem")).toHaveCount(6);
      await expect(page.locator("html")).toHaveJSProperty("scrollWidth", width);
    });
  }
}

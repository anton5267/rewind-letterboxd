import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForPageContent } from "./helpers";

const messages = {
  uk: "Пароль перевищує 72 байти UTF-8. Скоротіть його.",
  en: "Password exceeds 72 UTF-8 bytes. Shorten it.",
};
const emptyPage = { content: [], number: 0, size: 12, totalPages: 0, totalElements: 0, first: true, last: true };

/** These form checks intercept every API request; no account or password is written. */
async function isolateFormApi(page: Page) {
  const mutations: { path: string; body: Record<string, string> }[] = [];
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET") {
      mutations.push({ path, body: request.postDataJSON() as Record<string, string> });
      await route.fulfill({ status: path === "/api/auth/reset-password" ? 503 : 400, json: { message: "Form boundary test: mutation intercepted" } });
    } else if (path === "/api/auth/csrf") {
      await route.fulfill({ json: { token: "form-test-csrf" } });
    } else if (path === "/api/users/me") {
      await route.fulfill({ json: { id: 700001, username: "formreader", role: "USER" } });
    } else if (path === "/api/profile/me") {
      await route.fulfill({ json: {
        id: 700001, username: "formreader", displayName: null, email: "formreader@example.invalid", role: "USER", avatarUrl: null,
        stats: { watched: 0, watchlist: 0, favorites: 0, reviews: 0, ratings: 0 }, lists: [], recentRatings: [], recentReviews: [],
      } });
    } else if (path.endsWith("/social-links")) {
      await route.fulfill({ json: [] });
    } else if (path === "/api/newsletter/subscription") {
      await route.fulfill({ json: { subscribed: false } });
    } else if (path.includes("unread-count")) {
      await route.fulfill({ json: { count: 0 } });
    } else {
      await route.fulfill({ json: emptyPage });
    }
  });
  return mutations;
}

async function checkWritingBoundary(
  page: Page,
  password: Locator,
  submit: Locator,
  error: string,
  mutations: { path: string; body: Record<string, string> }[],
  endpoint: string,
  property: "password" | "newPassword",
  confirm?: Locator,
) {
  await expect(password).toHaveAttribute("maxlength", "72");
  await expect(password).toHaveAttribute("aria-describedby", /password-hint/);
  for (const value of ["ї".repeat(37), "🔑".repeat(19)]) {
    await password.clear();
    await password.fill(value);
    if (confirm) { await confirm.clear(); await confirm.fill(value); }
    await submit.click();
    await expect(page.getByRole("alert")).toHaveText(error);
    expect(mutations, "Overlong UTF-8 passwords must not reach the API").toHaveLength(0);
  }

  await password.clear();
  await password.pressSequentially("a".repeat(73));
  await expect(password, "The native character cap also prevents a 73rd ASCII byte").toHaveValue("a".repeat(72));

  for (const value of ["a".repeat(72), "ї".repeat(36), "🔑".repeat(18)]) {
    await password.clear();
    await password.fill(value);
    if (confirm) { await confirm.clear(); await confirm.fill(value); }
    const previousCount = mutations.length;
    const response = page.waitForResponse(result => new URL(result.url()).pathname === endpoint && result.request().method() !== "GET");
    await submit.click();
    expect((await response).status(), "A controlled response stops this valid boundary request before any account write").toBe(endpoint === "/api/auth/reset-password" ? 503 : 400);
    await expect(submit).toBeEnabled();
    expect(mutations).toHaveLength(previousCount + 1);
    expect(mutations.at(-1)).toEqual({ path: endpoint, body: expect.objectContaining({ [property]: value }) });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

for (const lang of ["uk", "en"] as const) {
  test(`registration blocks whitespace-only and too-short trimmed usernames in ${lang}`, async ({ page }) => {
    const mutations = await isolateFormApi(page);
    await page.goto(`/${lang}/register`);
    await waitForPageContent(page);
    await page.locator("#register-username").fill("   ");
    await page.locator("#register-email").fill("formreader@example.invalid");
    await page.locator("#register-password").fill("legacy-password");
    await page.locator('main button[type="submit"]').click();

    const nickname = page.locator("#register-username");
    await expect(nickname).toBeFocused();
    await expect(nickname).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#register-username-trim-validation")).toHaveText(lang === "uk" ? "Введіть щонайменше 3 символів." : "Enter at least 3 characters.");
    expect(mutations, "Invalid normalized usernames must not reach the API").toHaveLength(0);

    await nickname.fill(" a ");
    await page.locator('main button[type="submit"]').click();
    await expect(nickname).toBeFocused();
    expect(mutations, "A username shorter than 3 trimmed characters must not reach the API").toHaveLength(0);
  });

  test(`registration validates UTF-8 password boundaries in ${lang}`, async ({ page }) => {
    const mutations = await isolateFormApi(page);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(`/${lang}/register`);
    await waitForPageContent(page);
    await page.locator("#register-username").fill("formreader");
    await page.locator("#register-email").fill("formreader@example.invalid");
    const password = page.locator("#register-password");
    const submit = page.locator('main button[type="submit"]');
    await expect(password).toHaveAttribute("minlength", "8");
    await expect(page.locator("#register-password-hint")).toHaveText(lang === "uk"
      ? "Щонайменше 8 символів і до 72 байтів UTF-8. Українські літери та emoji можуть займати кілька байтів."
      : "At least 8 characters and up to 72 UTF-8 bytes. Ukrainian letters and emoji may use multiple bytes.");
    await password.fill("seven77");
    await submit.click();
    expect(mutations, "Registration passwords shorter than eight characters must not reach the API").toHaveLength(0);
    await password.fill("eight888");
    const response = page.waitForResponse(result => new URL(result.url()).pathname === "/api/auth/register" && result.request().method() === "POST");
    await submit.click();
    expect((await response).status()).toBe(400);
    expect(mutations).toHaveLength(1);
    expect(mutations[0]).toEqual({ path: "/api/auth/register", body: expect.objectContaining({ password: "eight888" }) });
    await expect(page.locator("#register-error")).toBeVisible();
    await expect(page.locator("#register-username")).toHaveAttribute("aria-invalid", "false");
    await expect(page.locator("#register-email")).toHaveAttribute("aria-invalid", "false");
    await expect(password).toHaveAttribute("aria-invalid", "false");
    mutations.length = 0;
    await checkWritingBoundary(page, page.locator("#register-password"), page.locator('main button[type="submit"]'), messages[lang], mutations, "/api/auth/register", "password");
  });

  test(`password reset validates UTF-8 password boundaries in ${lang}`, async ({ page }) => {
    const mutations = await isolateFormApi(page);
    await page.setViewportSize({ width: 393, height: 900 });
    await page.goto(`/${lang}/reset-password?token=unused-form-boundary-token`);
    await waitForPageContent(page);
    await checkWritingBoundary(page, page.locator("#reset-password"), page.locator('main button[type="submit"]'), messages[lang], mutations, "/api/auth/reset-password", "newPassword", page.locator("#reset-password-confirm"));
  });

  test(`profile validates UTF-8 password boundaries in ${lang}`, async ({ page }) => {
    const mutations = await isolateFormApi(page);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto(`/${lang}/profile?settings=authentication`);
    await expect(page.locator("#profile-current-password")).toBeVisible();
    await page.locator("#profile-current-password").fill("legacy");
    await checkWritingBoundary(page, page.locator("#profile-new-password"), page.locator('#settings-form-authentication button[type="submit"]'), messages[lang], mutations, "/api/profile/me/password", "newPassword", page.locator("#profile-confirm-new-password"));
  });
}

test("login keeps its six-character legacy password contract", async ({ page }) => {
  const mutations = await isolateFormApi(page);
  await page.goto("/en/login");
  await waitForPageContent(page);
  await page.locator("#login-email").fill("formreader@example.invalid");
  const password = page.locator("#login-password");
  await expect(password).toHaveAttribute("minlength", "6");
  await expect(password).toHaveAttribute("maxlength", "100");
  await password.fill("legacy");
  const response = page.waitForResponse(result => new URL(result.url()).pathname === "/api/auth/login" && result.request().method() === "POST");
  await page.locator('main button[type="submit"]').click();
  expect((await response).status()).toBe(400);
  expect(mutations).toEqual([{ path: "/api/auth/login", body: { email: "formreader@example.invalid", password: "legacy" } }]);
});

test("editing either credential clears feedback from the rejected login attempt", async ({ page }) => {
  await isolateFormApi(page);
  let requests = 0;
  await page.route("**/api/auth/login", async route => {
    requests += 1;
    await route.fulfill({ status: 401, json: { message: "Invalid credentials" } });
  });
  await page.goto("/en/login");
  await waitForPageContent(page);
  const email = page.locator("#login-email");
  const password = page.locator("#login-password");
  const alert = page.locator("#login-error");
  const submit = page.locator('main button[type="submit"]');
  await email.fill("formreader@example.invalid");
  await password.fill("legacy");

  for (const [field, value] of [[password, "corrected-password"], [email, "corrected@example.invalid"]] as const) {
    const previousRequests = requests;
    await submit.click();
    await expect(alert).toBeFocused();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(password).toHaveAttribute("aria-invalid", "true");
    await field.fill(value);
    await expect(alert).toHaveCount(0);
    await expect(email).toHaveAttribute("aria-invalid", "false");
    await expect(password).toHaveAttribute("aria-invalid", "false");
    await expect(field).toBeFocused();
    expect(requests).toBe(previousRequests + 1);
  }
});

test("login offers recovery guidance for a weak_password error", async ({ page }) => {
  await isolateFormApi(page);
  await page.route("**/api/auth/login", route => route.fulfill({
    status: 400,
    json: { code: "weak_password", message: "Password does not meet current security requirements" },
  }));
  await page.goto("/uk/login");
  await waitForPageContent(page);
  await page.locator("#login-email").fill("legacy@example.invalid");
  await page.locator("#login-password").fill("legacy");
  await page.locator('main button[type="submit"]').click();
  await expect(page.getByRole("alert")).toHaveText("Цей пароль не відповідає оновленим вимогам безпеки. Скористайтеся відновленням пароля й задайте пароль щонайменше з 8 символів.");
  await expect(page.locator("#login-email")).toHaveAttribute("aria-invalid", "false");
  await expect(page.locator("#login-password")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("link", { name: "Забули пароль?" })).toBeVisible();
});

test("registration success moves keyboard focus to its heading", async ({ page }) => {
  await isolateFormApi(page);
  await page.route("**/api/auth/register", route => route.fulfill({ status: 200, json: {} }));
  await page.goto("/uk/register");
  await waitForPageContent(page);
  await page.locator("#register-username").fill("formreader");
  await page.locator("#register-email").fill("formreader@example.invalid");
  await page.locator("#register-password").fill("eight888");
  await page.locator('main button[type="submit"]').click();
  const heading = page.locator("#register-success-title");
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await heading.press("Tab");
  await expect(page.getByRole("button", { name: "Перейти до входу" })).toBeFocused();
});

test("a failed recovery email request preserves a valid address for retry", async ({ page }) => {
  await isolateFormApi(page);
  let requests = 0;
  await page.route("**/api/auth/forgot-password", route => route.fulfill({ status: ++requests === 1 ? 503 : 200, json: {} }));
  await page.goto("/en/forgot-password");
  await waitForPageContent(page);
  const email = page.locator("#forgot-password-email");
  const submit = page.locator('main button[type="submit"]');
  const address = "recover@example.invalid";
  await email.fill(address);
  await submit.click();
  const error = page.locator("#forgot-password-error");
  await expect(error).toBeFocused();
  await expect(email).toHaveValue(address);
  await expect(email).toHaveAttribute("aria-invalid", "false");
  await submit.click();
  await expect(error).toHaveCount(0);
  const sent = page.getByRole("status").filter({ hasText: /reset link/i });
  await expect(sent).toBeFocused();
  await email.fill("another@example.invalid");
  await expect(sent).toHaveCount(0);
  expect(requests).toBe(2);
});

test("an expired reset link lets the user request a new one without returning to login", async ({ page }) => {
  await isolateFormApi(page);
  await page.route("**/api/auth/reset-password", route => route.fulfill({ status: 400, json: {} }));
  await page.goto("/en/reset-password?token=expired-fixture-token");
  await waitForPageContent(page);
  await page.locator("#reset-password").fill("new-password");
  await page.locator("#reset-password-confirm").fill("new-password");
  await page.locator('main button[type="submit"]').click();
  await expect(page.locator("#reset-password-error")).toBeFocused();
  await page.keyboard.press("Tab");
  const request = page.getByRole("link", { name: "Request a new reset link" });
  await expect(request).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en\/forgot-password\/?$/);
  await expect(page.locator("#forgot-password-email")).toBeVisible();
});

test("password reset points to a mismatched confirmation and preserves both values on retry", async ({ page }) => {
  await isolateFormApi(page);
  const submitted: string[] = [];
  await page.route("**/api/auth/reset-password", async route => {
    submitted.push(route.request().postDataJSON().newPassword);
    await route.fulfill({ status: submitted.length === 1 ? 503 : 200, json: {} });
  });
  await page.goto("/en/reset-password?token=retry-fixture-token");
  await waitForPageContent(page);
  const password = page.locator("#reset-password");
  const confirm = page.locator("#reset-password-confirm");
  const submit = page.locator('main button[type="submit"]');
  const error = page.locator("#reset-password-error");
  await password.fill("new-password");
  await confirm.fill("different-password");
  await submit.click();
  await expect(error).toHaveText("Passwords do not match.");
  await expect(password).toHaveAttribute("aria-invalid", "false");
  await expect(confirm).toHaveAttribute("aria-invalid", "true");
  await confirm.fill("still-different");
  await expect(error).toBeVisible();
  await expect(submit).toBeDisabled();
  expect(submitted).toHaveLength(0);

  await confirm.fill("new-password");
  await expect(error).toHaveCount(0);
  await submit.click();
  await expect(error).toContainText("Check your connection");
  await expect(error).toBeFocused();
  for (const field of [password, confirm]) {
    await expect(field).toHaveValue("new-password");
    await expect(field).toHaveAttribute("aria-invalid", "false");
  }
  await submit.click();
  await expect(page.getByRole("status").filter({ hasText: "Password changed." })).toBeFocused();
  expect(submitted).toEqual(["new-password", "new-password"]);
});

test("password reset clears a corrected byte-limit error from the affected field", async ({ page }) => {
  await isolateFormApi(page);
  await page.goto("/uk/reset-password?token=byte-limit-fixture-token");
  await waitForPageContent(page);
  const password = page.locator("#reset-password");
  const confirm = page.locator("#reset-password-confirm");
  const submit = page.locator('main button[type="submit"]');
  const error = page.locator("#reset-password-error");
  await password.fill("new-password");
  await confirm.fill("ї".repeat(37));
  await submit.click();
  await expect(error).toHaveText(messages.uk);
  await expect(password).toHaveAttribute("aria-invalid", "false");
  await expect(confirm).toHaveAttribute("aria-invalid", "true");
  await confirm.fill("new-password");
  await expect(error).toHaveCount(0);
  await expect(confirm).toHaveAttribute("aria-invalid", "false");
  await expect(submit).toBeEnabled();
});

import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const evidenceDir = resolve(process.cwd(), "../artifacts/visual-audit-20261125/auth");

for (const language of ["uk", "en"] as const) {
  test(`${language} desktop registration rejects passwords above the UTF-8 byte limit`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 1752 });
    await page.goto(`/${language}/register`);
    await waitForAuthStyles(page);
    await fillRegistrationForm(page, "а".repeat(37));
    await page.locator('main button[type="submit"]').click();
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expectDesktopErrorInsideCard(page, alert);
    await saveCapture(page, `register-password-limit-${language}-desktop-1440x1752.png`);
  });

  test(`${language} desktop registration keeps API errors inside the current auth card`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await installRegistrationFailure(page);
    await page.setViewportSize({ width: 1440, height: 1752 });
    await page.goto(`/${language}/register`);
    await waitForAuthStyles(page);
    await fillRegistrationForm(page);
    await page.locator('main button[type="submit"]').click();
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expectDesktopErrorInsideCard(page, alert);
    await saveCapture(page, `register-request-error-${language}-desktop-1440x1752.png`);
  });

  test(`${language} desktop registration confirmation works with either auth transport`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await installSuccessfulSignup(page);
    await page.setViewportSize({ width: 1440, height: 1752 });
    await page.goto(`/${language}/register`);
    await waitForAuthStyles(page);
    await fillRegistrationForm(page);
    await page.locator('main button[type="submit"]').click();
    const main = page.locator("main[data-register-success]");
    const card = main.locator("[class*=card]");
    const heading = main.getByRole("heading", { name: language === "uk" ? "Акаунт створено" : "Account created" });
    const notice = main.getByRole("status");
    const action = main.getByRole("button", { name: language === "uk" ? "Перейти до входу" : "Go to login" });
    await expect(heading).toBeVisible();
    const cardBox = await card.boundingBox();
    const contentBoxes = [await heading.boundingBox(), await notice.boundingBox(), await action.boundingBox()];
    expect(cardBox).not.toBeNull();
    for (const box of contentBoxes) {
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(cardBox!.x);
      expect(box!.x + box!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);
      expect(box!.y).toBeGreaterThanOrEqual(cardBox!.y);
      expect(box!.y + box!.height).toBeLessThanOrEqual(cardBox!.y + cardBox!.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
    await heading.evaluate(node => (node as HTMLElement).blur());
    await saveCapture(page, `register-success-${language}-desktop-1440x1752.png`);
  });
}

async function fillRegistrationForm(page: Page, password = "secure-pass-123") {
  await page.locator("#register-username").fill("rewind-member");
  await page.locator("#register-email").fill("member@example.invalid");
  await page.locator("#register-password").fill(password);
}

async function expectDesktopErrorInsideCard(page: Page, alert: Locator) {
  const card = page.locator("main [class*=card]");
  const cardBox = await card.boundingBox();
  const alertBox = await alert.boundingBox();
  const submitBox = await page.locator('main button[type="submit"]').boundingBox();
  expect(cardBox).not.toBeNull();
  expect(alertBox).not.toBeNull();
  expect(submitBox).not.toBeNull();
  expect(alertBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
  expect(alertBox!.x + alertBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);
  expect(submitBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
  expect(submitBox!.x + submitBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  await alert.evaluate(node => (node as HTMLElement).blur());
}

async function installRegistrationFailure(page: Page) {
  await page.route(url => new URL(url).pathname.endsWith("/api/auth/csrf"), route => route.fulfill({ status: 200, json: { token: "register-desktop-fixture" } }));
  await page.route(url => new URL(url).pathname.endsWith("/api/auth/register"), route => route.fulfill({ status: 503, json: { message: "fixture registration failure" } }));
  await page.route(url => new URL(url).pathname.endsWith("/auth/v1/signup"), route => route.fulfill({ status: 500, json: { message: "fixture registration failure" } }));
}

async function waitForAuthStyles(page: Page) {
  await expect.poll(() => page.locator("body").evaluate(element => getComputedStyle(element).margin)).toBe("0px");
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.locator("main [class*=card]").evaluate(element => element.getBoundingClientRect().x)).toBe(121);
}

async function installSuccessfulSignup(page: Page) {
  await page.route(url => new URL(url).pathname.endsWith("/api/auth/csrf"), route => route.fulfill({ status: 200, json: { token: "register-desktop-fixture" } }));
  await page.route(url => new URL(url).pathname.endsWith("/api/auth/register"), route => route.fulfill({ status: 200, json: { confirmationRequired: true } }));
  await page.route(url => new URL(url).pathname.endsWith("/auth/v1/signup"), route => route.fulfill({ status: 200, json: {
    user: {
      id: "b1f5872a-148b-4878-8581-06b809b2992f",
      aud: "authenticated",
      role: "authenticated",
      email: "member@example.invalid",
      created_at: new Date().toISOString(),
    },
    session: null,
  } }));
}

async function saveCapture(page: Page, name: string) {
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: resolve(evidenceDir, name), fullPage: true });
}

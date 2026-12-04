import { expect, test, type Page, type Route } from "@playwright/test";
import { installHostedAuthFixture, signInHostedFixture } from "./fixtures/hosted-auth";

const user = { id: 987001, username: "password-fixture-owner", role: "USER" };
const profile = {
  ...user, displayName: "Password Fixture Owner", email: "password-fixture@example.invalid",
  avatarUrl: null, bio: null, location: null, pronoun: null, supabaseLinked: true,
  stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
  lists: [], recentRatings: [], recentReviews: [],
};
const currentPassword = "Fixture-current-password-123!";
const newPassword = "Fixture-new-password-456!";
const emptyPage = { content: [], number: 0, size: 12, totalPages: 0, totalElements: 0 };

async function installFixture(page: Page, onPassword: (route: Route) => Promise<void>, beforeLogout?: () => Promise<void>) {
  let logoutCalls = 0;
  await page.context().route("**/auth/v1/logout**", async route => {
    logoutCalls += 1;
    await beforeLogout?.();
    return route.fulfill({ json: {} });
  });
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/api/profile/me/password") return onPassword(route);
    if (pathname === "/api/auth/logout") {
      logoutCalls += 1;
      return route.fulfill({ status: 204 });
    }
    if (pathname === "/api/users/me") return logoutCalls > 0
      ? route.fulfill({ status: 401, json: {} }) : route.fulfill({ json: user });
    if (pathname === "/api/profile/me") return route.fulfill({ json: profile });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "password-fixture-csrf" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname.includes("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname.endsWith("/ratings") || pathname.endsWith("/reviews") || pathname.endsWith("/favorites")
      || pathname.endsWith("/activity") || pathname.endsWith("/following") || pathname.endsWith("/followers")) {
      return route.fulfill({ json: emptyPage });
    }
    return route.fulfill({ json: [] });
  });
  return () => logoutCalls;
}

for (const lang of ["uk", "en"] as const) {
  const copy = lang === "uk"
    ? { change: "Змінити пароль", error: "Перевірте поточний і новий пароль.", changed: "Пароль змінено. Увійдіть знову." }
    : { change: "Change password", error: "Check your current and new passwords.", changed: "Password changed. Please log in again." };

  test(`correcting an overlong password clears the warning before another submit in ${lang}`, async ({ page }) => {
    await installHostedAuthFixture(page.context());
    let changes = 0;
    await installFixture(page, route => {
      changes++;
      return route.fulfill({ status: 503, json: {} });
    });
    await page.setViewportSize({ width: lang === "uk" ? 393 : 1440, height: 900 });
    await signInHostedFixture(page, lang);
    await page.goto(`/${lang}/profile?settings=authentication`);
    const form = page.locator("#settings-form-authentication");
    const password = form.locator("#profile-new-password");
    const confirmation = form.locator("#profile-confirm-new-password");
    await form.locator("#profile-current-password").fill(currentPassword);
    await password.fill("ї".repeat(37));
    await confirmation.fill("ї".repeat(37));
    await form.getByRole("button", { name: copy.change, exact: true }).click();
    const error = page.locator("#profile-action-error");
    await expect(error).toBeVisible();
    await expect(password).toBeFocused();
    await expect(password).toHaveAttribute("aria-invalid", "true");
    await password.fill(newPassword);
    await expect(error).toHaveCount(0);
    await expect(password).toHaveAttribute("aria-invalid", "false");
    await expect(password).toHaveAttribute("aria-describedby", "profile-password-hint");
    await expect(password).toBeFocused();
    expect(changes).toBe(0);
  });

  test(`password visibility controls work independently without submitting in ${lang}`, async ({ page }) => {
    await installHostedAuthFixture(page.context());
    let passwordRequests = 0;
    await installFixture(page, async route => {
      passwordRequests += 1;
      return route.fulfill({ status: 503, json: { message: "Visibility control must not submit the form" } });
    });
    await page.setViewportSize({ width: 393, height: 900 });
    await signInHostedFixture(page, lang);
    await page.goto(`/${lang}/profile?settings=profile`);
    const displayName = page.locator("#profile-display-name");
    await displayName.fill("Unsubmitted fixture name");
    const changeLink = page.getByRole("link", { name: copy.change, exact: true });
    await expect(changeLink).toBeVisible();
    expect((await changeLink.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await changeLink.click();
    await expect(page).toHaveURL(`/${lang}/profile?settings=authentication`);

    const form = page.locator("#settings-form-authentication");
    const fields = [
      form.locator("#profile-current-password"),
      form.locator("#profile-new-password"),
      form.locator("#profile-confirm-new-password"),
    ];
    for (const field of fields) await expect(field).toHaveAttribute("type", "password");
    await fields[0].fill(currentPassword);
    await fields[1].fill(newPassword);
    await fields[2].fill(newPassword);

    const showLabel = lang === "uk" ? "Показати пароль" : "Show password";
    const hideLabel = lang === "uk" ? "Приховати пароль" : "Hide password";
    const visibilityButtons = form.locator('button[type="button"]');
    await expect(visibilityButtons).toHaveCount(3);
    const first = visibilityButtons.nth(0);
    const second = visibilityButtons.nth(1);
    const third = visibilityButtons.nth(2);
    for (const button of [first, second, third]) await expect(button).toHaveAttribute("type", "button");

    await first.click();
    await expect(fields[0]).toHaveAttribute("type", "text");
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(first).toHaveAccessibleName(hideLabel);
    await expect(fields[1]).toHaveAttribute("type", "password");
    await expect(fields[2]).toHaveAttribute("type", "password");

    await second.click();
    await expect(fields[1]).toHaveAttribute("type", "text");
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await third.click();
    await expect(fields[2]).toHaveAttribute("type", "text");
    await first.click();
    await expect(fields[0]).toHaveAttribute("type", "password");
    await expect(first).toHaveAttribute("aria-pressed", "false");
    await expect(fields[1]).toHaveAttribute("type", "text");
    await expect(fields[2]).toHaveAttribute("type", "text");
    expect(passwordRequests).toBe(0);
    await page.getByRole("link", { name: lang === "uk" ? "Назад" : "Back", exact: true }).click();
    await expect(page).toHaveURL(`/${lang}/profile?settings=profile`);
    await expect(displayName).toHaveValue("Unsubmitted fixture name");
  });

  test(`password settings retry focuses action error and signs out after success in ${lang}`, async ({ page }) => {
    await installHostedAuthFixture(page.context());
    const passwordBodies: Record<string, unknown>[] = [];
    let releaseLogout!: () => void;
    const logoutGate = new Promise<void>(resolve => { releaseLogout = resolve; });
    const logoutCalls = await installFixture(page, async route => {
      passwordBodies.push(route.request().postDataJSON());
      return passwordBodies.length === 1
        ? route.fulfill({ status: 503, json: { message: "Fixture password update failure" } })
        : route.fulfill({ status: 200, body: "Password updated" });
    }, () => logoutGate);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signInHostedFixture(page, lang);
    await page.goto(`/${lang}/profile?settings=authentication`);
    const form = page.locator("#settings-form-authentication");
    await form.locator("#profile-current-password").fill(currentPassword);
    await form.locator("#profile-new-password").fill(newPassword);
    await form.locator("#profile-confirm-new-password").fill(newPassword);
    const submit = form.getByRole("button", { name: copy.change, exact: true });
    await submit.focus();
    await submit.press("Enter");
    const error = page.locator("#profile-action-error");
    await expect(error).toHaveText(copy.error);
    await expect(error).toBeFocused();
    await expect(form.locator("#profile-current-password")).toHaveValue(currentPassword);
    await expect(form.locator("#profile-new-password")).toHaveValue(newPassword);
    await expect(form.locator("#profile-confirm-new-password")).toHaveValue(newPassword);
    expect(logoutCalls()).toBe(0);

    try {
      await submit.click();
      await expect.poll(logoutCalls).toBe(1);
      await expect(form).toHaveAttribute("aria-busy", "true");
      await expect(form.getByRole("button", { name: lang === "uk" ? "Збереження…" : "Saving…" })).toBeDisabled();
      await expect(form.locator("#profile-current-password")).toBeDisabled();
      await expect(form.locator("#profile-current-password")).toHaveValue("");
    } finally {
      releaseLogout();
    }
    await expect(page).toHaveURL(`/${lang}/login?passwordChanged=1`);
    await expect(page.getByText(copy.changed, { exact: true })).toBeVisible();
    expect(logoutCalls()).toBe(1);
    expect(passwordBodies).toEqual([
      { currentPassword, newPassword },
      { currentPassword, newPassword },
    ]);
  });

  test(`password settings delayed failure stays scoped after switching tabs in ${lang}`, async ({ page }) => {
    await installHostedAuthFixture(page.context());
    let releaseFailure!: () => void;
    const responseGate = new Promise<void>(resolve => { releaseFailure = resolve; });
    const logoutCalls = await installFixture(page, async route => {
      await responseGate;
      await route.fulfill({ status: 503, json: { message: "Delayed fixture password failure" } });
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signInHostedFixture(page, lang);
    await page.goto(`/${lang}/profile?settings=authentication`);
    const form = page.locator("#settings-form-authentication");
    await form.locator("#profile-current-password").fill(currentPassword);
    await form.locator("#profile-new-password").fill(newPassword);
    await form.locator("#profile-confirm-new-password").fill(newPassword);
    const requestStarted = page.waitForRequest(request => new URL(request.url()).pathname === "/api/profile/me/password");
    await form.getByRole("button", { name: copy.change, exact: true }).click();
    await requestStarted;
    await page.locator(`a[href="/${lang}/profile?settings=profile"]:visible`).first().click();
    await expect(page).toHaveURL(`/${lang}/profile?settings=profile`);
    const displayName = page.locator("#profile-display-name");
    await displayName.fill("Unaffected profile draft");
    await displayName.focus();
    const requestFinished = page.waitForResponse(response => new URL(response.url()).pathname === "/api/profile/me/password");
    releaseFailure();
    await requestFinished;
    await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
    await expect(page.locator("#profile-action-error")).toHaveCount(0);
    await expect(displayName).toBeFocused();
    await expect(displayName).toHaveValue("Unaffected profile draft");
    expect(logoutCalls()).toBe(0);

    await page.locator(`a[href="/${lang}/profile?settings=authentication"]:visible`).first().click();
    for (const id of ["profile-current-password", "profile-new-password", "profile-confirm-new-password"]) {
      await expect(form.locator(`#${id}`)).toHaveValue("");
    }
  });
}

import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const empty = { content: [], number: 0, totalPages: 0, totalElements: 0 };
async function fixture(context: BrowserContext, options: { hold?: boolean; failFirst?: boolean } = {}) {
  const images = new Map<number, { avatarUrl: string | null; bannerUrl: string | null }>();
  const files = new Map<string, { body: Buffer; contentType: string }>();
  const uploadedBodies = new Map<string, Buffer>();
  const writes: { actor: number; expectedUserId: string | null; kind: string; method: string; type: string; size: number }[] = [];
  let failed = false;
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  const media = (id: number) => images.get(id) ?? { avatarUrl: null, bannerUrl: null };
  const profile = (id: number) => ({
    id, username: `reader-${id}`, displayName: "Profile Reader", email: "fixture@example.invalid", role: "USER", ...media(id),
    givenName: null, familyName: null, bio: null, location: null, pronoun: null, replyPreference: "ANYONE", supabaseLinked: true,
    ratingDistribution: [], socialLinks: [], hq: false,
    stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 }, lists: [], recentRatings: [], recentReviews: [],
  });
  const session = (id: number) => ({
    access_token: `fixture-access-${id}`, refresh_token: `fixture-refresh-${id}`, token_type: "bearer", expires_in: 3600,
    user: { id: `b1f5872a-148b-4878-8581-06b809b2992${id}`, email: "fixture@example.invalid", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-11-14T00:00:00Z" },
  });
  if (context.browser()?.browserType().name() === "webkit") {
    // WebKit's intercepted requests can omit Blob bodies. Capture the bytes
    // before native send so the mock can still serve back the actual image.
    await context.exposeBinding("recordProfileMediaBody", (_, url: string, bytes: number[]) => {
      uploadedBodies.set(url, Buffer.from(bytes));
    });
    await context.addInitScript(() => {
      const requestUrls = new WeakMap<XMLHttpRequest, string>();
      const open = XMLHttpRequest.prototype.open;
      const send = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: Parameters<typeof open>) {
        requestUrls.set(this, new URL(args[1], location.href).href);
        Reflect.apply(open, this, args);
      };
      XMLHttpRequest.prototype.send = function (body) {
        const url = requestUrls.get(this);
        if (!url || !new URL(url).pathname.includes("/api/profile/me/media/") || !(body instanceof Blob)) {
          return send.call(this, body);
        }
        const browser = window as Window & { recordProfileMediaBody(url: string, bytes: number[]): Promise<void> };
        void body.arrayBuffer().then(async buffer => {
          await browser.recordProfileMediaBody(url, Array.from(new Uint8Array(buffer)));
          send.call(this, body);
        });
      };
    });
  }
  await context.route("**/auth/v1/**", route => route.fulfill({ status: 404, json: {} }));
  await context.route("**/auth/v1/token**", route => route.fulfill({ json: session(7) }));
  await context.route("**/auth/v1/verify**", route => route.fulfill({ json: session(6) }));
  await context.route("https://images.invalid/**", route => {
    const file = files.get(route.request().url());
    return route.fulfill(file ? { status: 200, ...file } : { status: 404 });
  });
  await context.route(url => url.pathname.startsWith("/api/") || url.pathname.includes("/functions/v1/rewind-api/api/"), async route => {
    const request = route.request();
    const url = new URL(request.url());
    const apiPath = url.pathname.slice(url.pathname.indexOf("/api/"));
    const actor = request.headers().authorization?.endsWith("6") ? 6 : 7;
    if (apiPath === "/api/users/me") return route.fulfill({ json: { id: actor, username: `reader-${actor}`, role: "USER" } });
    if (apiPath === "/api/profile/me") return route.fulfill({ json: profile(actor) });
    if (apiPath === "/api/users/7/profile") return route.fulfill({ json: { ...profile(7), followersCount: 0, followingCount: 0 } });
    if (apiPath.startsWith("/api/profile/me/media/")) {
      const kind = apiPath.split("/").at(-1)!;
      const body = request.postDataBuffer() ?? uploadedBodies.get(request.url());
      uploadedBodies.delete(request.url());
      writes.push({ actor, expectedUserId: url.searchParams.get("expectedUserId"), kind, method: request.method(), type: request.headers()["content-type"], size: body?.length ?? 0 });
      if (options.hold) await gate;
      if (options.failFirst && !failed) { failed = true; return route.fulfill({ status: 503, json: {} }); }
      const next = { ...media(actor), [kind === "avatar" ? "avatarUrl" : "bannerUrl"]: request.method() === "DELETE" ? null : `https://images.invalid/${actor}/${kind}.png` };
      if (request.method() === "POST") {
        if (!body?.length) throw new Error("Missing profile media upload body");
        files.set(`https://images.invalid/${actor}/${kind}.png`, { body, contentType: request.headers()["content-type"] });
      }
      images.set(actor, next);
      return route.fulfill({ json: next });
    }
    if (apiPath.includes("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (apiPath.endsWith("social-links") || apiPath === "/api/lists/my") return route.fulfill({ json: [] });
    return route.fulfill({ json: empty });
  });
  return { writes, release };
}
async function login(page: Page, lang = "en", tab = "avatar") {
  await page.goto(`/${lang}/login`);
  await page.getByLabel(lang === "uk" ? "Електронна пошта" : "Email", { exact: true }).fill("fixture@example.invalid");
  await page.getByLabel(lang === "uk" ? "Пароль" : "Password", { exact: true }).fill("fixture-password-only");
  await page.getByRole("button", { name: lang === "uk" ? "Увійти" : "Log in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${lang}/films/?$`));
  await page.goto(`/${lang}/profile?settings=${tab}`);
}
async function picture(page: Page, type = "image/png") {
  const encoded = await page.evaluate(mime => {
    const canvas = document.createElement("canvas");
    canvas.width = 32; canvas.height = 24;
    canvas.getContext("2d")!.fillRect(0, 0, 32, 24);
    return canvas.toDataURL(mime).split(",")[1];
  }, type);
  return { name: type === "image/png" ? "avatar.png" : "banner.jpg", mimeType: type, buffer: Buffer.from(encoded, "base64") };
}
async function publish(page: Page, lang = "en") {
  const dialog = page.getByRole("dialog");
  await expect.poll(() => dialog.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(32);
  await dialog.getByRole("button", { name: lang === "uk" ? "Опублікувати" : "Publish", exact: true }).click();
}

for (const lang of ["uk", "en"] as const) {
  test(`profile image preview stays local until confirmed in ${lang}`, async ({ context, page }) => {
    const state = await fixture(context);
    await page.setViewportSize({ width: 320, height: 568 });
    await login(page, lang);
    for (const kind of ["avatar", "banner"]) {
      const panel = page.locator(`[data-profile-media-panel="${kind}"]`);
      const select = panel.getByRole("button").first();
      const input = panel.locator("input");
      const file = await picture(page);
      expect((await select.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await input.setInputFiles(file);
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText(lang === "uk" ? "публічному профілі" : "public profile");
      await expect(dialog.locator("img")).toHaveAttribute("src", /^blob:/);
      await expect(dialog.getByRole("button").last()).toBeEnabled();
      await page.screenshot({ path: test.info().outputPath(`preview-${kind}-${lang}.png`) });
      await expect(dialog.getByRole("button", { name: lang === "uk" ? "Скасувати" : "Cancel" })).toBeFocused();
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      for (const button of await dialog.getByRole("button").all()) {
        await expect(button).toBeInViewport({ ratio: 1 });
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(select).toBeFocused();
      expect(state.writes).toHaveLength(0);
    }
  });

  test(`profile images validate, retry, persist and clear in ${lang}`, async ({ context, page }) => {
    const state = await fixture(context, { failFirst: true });
    await page.setViewportSize({ width: lang === "uk" ? 393 : 1440, height: 900 });
    await login(page, lang);
    const avatarPanel = page.locator('section[aria-labelledby="settings-avatar-title"]');
    const bannerPanel = page.locator('section[aria-labelledby="settings-banner-title"]');
    const selectAvatar = avatarPanel.getByRole("button").first();
    const banner = page.locator('input[type="file"]').nth(1);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), selectAvatar.click()]);
    await chooser.setFiles({ name: "script.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
    await expect(page.getByRole("alert")).toBeVisible();
    expect(state.writes).toHaveLength(0);
    await chooser.setFiles(await picture(page));
    await publish(page, lang);
    await expect(page.getByRole("button", { name: lang === "uk" ? "Спробувати ще" : "Retry", exact: true })).toBeVisible();
    await page.getByRole("button", { name: lang === "uk" ? "Спробувати ще" : "Retry", exact: true }).click();
    const removeAvatar = page.getByRole("button", { name: lang === "uk" ? "Прибрати аватар" : "Remove avatar", exact: true });
    await expect(removeAvatar).toBeVisible();
    await expect(selectAvatar).toBeFocused();
    await banner.setInputFiles(await picture(page, "image/jpeg"));
    await publish(page, lang);
    const removeBanner = page.getByRole("button", { name: lang === "uk" ? "Прибрати банер" : "Remove banner", exact: true });
    await expect(removeBanner).toBeVisible();
    await expect.poll(() => page.locator('img[src="https://images.invalid/7/banner.png"]').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(32);
    await page.reload(); await expect(removeAvatar).toBeVisible(); await expect(removeBanner).toBeVisible();
    for (const width of [1440, 1024, 900, 393, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const desktop = width >= 1024;
      const phone = width <= 767;
      const previewHeight = desktop ? 543 : phone ? 158 : 320;
      const avatarSize = desktop ? 265 : phone ? 90 : 150;
      const radius = desktop ? "37px" : "20px";
      for (const panel of [avatarPanel, bannerPanel]) {
        const preview = panel.locator("div").first();
        await expect(preview).toHaveCSS("border-radius", radius);
        expect((await preview.boundingBox())!.height).toBeCloseTo(previewHeight, 0);
        await expect(preview.locator("img")).toHaveCSS("object-fit", "cover");
        if (desktop) {
          const box = (await preview.boundingBox())!;
          expect(box.width).toBeCloseTo(width === 1440 ? 1200 : 976, 0);
          const select = (await panel.getByRole("button").first().boundingBox())!;
          expect(select.width).toBeCloseTo(282, 0);
          expect(select.height).toBeGreaterThanOrEqual(79);
          if (lang === "en") expect(select.height).toBeCloseTo(79, 0);
          expect(select.x + select.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
          expect(select.y - box.y - box.height).toBeCloseTo(31, 0);
        }
      }
      await expect(avatarPanel.locator("img")).toHaveCSS("width", avatarSize + "px");
      await expect(avatarPanel.locator("img")).toHaveCSS("height", avatarSize + "px");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      if (width === 1440 || width === 393) await page.screenshot({ path: test.info().outputPath(`media-layout-${lang}-${width}.png`), fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await selectAvatar.focus();
    await expect(selectAvatar).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Tab");
    await expect(removeAvatar).toBeFocused();
    await expect(removeAvatar).toHaveCSS("outline-style", "solid");
    await page.screenshot({ path: test.info().outputPath(`profile-media-${lang}.png`), fullPage: true });
    await removeAvatar.press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: lang === "uk" ? "Скасувати" : "Cancel" }).click();
    await expect(removeAvatar).toBeFocused();
    expect(state.writes).toHaveLength(3);
    await removeAvatar.press("Enter");
    await dialog.getByRole("button", { name: lang === "uk" ? "Прибрати аватар" : "Remove avatar" }).click();
    await expect(removeAvatar).toHaveCount(0);
    await expect(selectAvatar).toBeFocused();
    await page.keyboard.press("Tab");
    const selectBanner = bannerPanel.getByRole("button").first();
    await expect(selectBanner).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(removeBanner).toBeFocused();
    await removeBanner.press("Enter");
    await dialog.getByRole("button", { name: lang === "uk" ? "Прибрати банер" : "Remove banner" }).click();
    await expect(removeBanner).toHaveCount(0);
    await expect(selectBanner).toBeFocused();
    expect(state.writes.map(write => [write.expectedUserId, write.kind, write.method, write.type])).toEqual([
      ["7", "avatar", "POST", "image/png"], ["7", "avatar", "POST", "image/png"], ["7", "banner", "POST", "image/jpeg"],
      ["7", "avatar", "DELETE", undefined], ["7", "banner", "DELETE", undefined],
    ]);
    expect(state.writes.slice(0, 3).every(write => write.size > 20 && write.size <= 2097152)).toBe(true);
  });
}
test("upload preserves the mobile metadata draft and locks simultaneous saves", async ({ context, page }) => {
  const state = await fixture(context, { hold: true });
  try {
    await page.setViewportSize({ width: 393, height: 900 });
    await login(page, "en", "profile");
    const name = page.locator("#profile-display-name");
    await name.fill("Unsaved name");
    await page.locator('input[type="file"]').first().setInputFiles(await picture(page));
    await publish(page);
    await expect.poll(() => state.writes.length).toBe(1);
    await expect(page.locator('button[form="settings-form-profile"]')).toBeDisabled();
    const cancel = page.getByRole("link", { name: "Cancel", exact: true });
    await cancel.focus();
    state.release();
    await expect(page.getByRole("button", { name: "Remove avatar", exact: true })).toBeVisible();
    await expect(name).toHaveValue("Unsaved name");
    await expect(name).toBeEnabled();
    await expect(cancel).toBeFocused();
  } finally { state.release(); }
});
test("saved banner renders in own and public profiles across tablet and phone layouts", async ({ context, page }) => {
  await fixture(context);
  await page.setViewportSize({ width: 900, height: 900 });
  await login(page);
  await page.locator('input[type="file"]').nth(1).setInputFiles(await picture(page));
  await publish(page);
  await expect(page.getByRole("button", { name: "Remove banner", exact: true })).toBeVisible();
  const preview = page.locator('img[src="https://images.invalid/7/banner.png"]');
  await expect.poll(() => preview.evaluate(image => image.getBoundingClientRect().height)).toBe(320);
  await page.goto("/en/profile");
  const ownHero = page.locator('section[aria-labelledby="profile-identity"]');
  await expect.poll(() => ownHero.evaluate(element => getComputedStyle(element, "::before").backgroundImage)).toMatch(/images\.invalid\/7\/banner\.png/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => ownHero.evaluate(element => getComputedStyle(element, "::before").backgroundImage)).toMatch(/images\.invalid\/7\/banner\.png/);
  await page.goto("/en/users/7");
  await expect(page.locator('section[aria-labelledby="public-profile-title"]')).toHaveCSS("background-image", /images\.invalid\/7\/banner\.png/);
  await page.setViewportSize({ width: 393, height: 900 });
  await expect(page.locator('section[aria-labelledby="public-profile-title"]')).toHaveCSS("background-image", /images\.invalid\/7\/banner\.png/);
});
test("malformed favorites do not prevent profile photo selection or retry", async ({ context, page }) => {
  const state = await fixture(context);
  await page.setViewportSize({ width: 393, height: 852 });
  await login(page);
  let attempts = 0;
  await page.route("**/api/profile/me/favorites**", route => {
    attempts++;
    return route.fulfill({ json: attempts === 1 ? [] : empty });
  });
  await page.goto("/en/profile?settings=profile");
  const favorites = page.locator("[data-profile-favorites]");
  const retry = favorites.getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles(await picture(page));
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  expect(state.writes).toEqual([]);
  await retry.click();
  await expect.poll(() => attempts).toBe(2);
  await expect(favorites.getByRole("alert")).toHaveCount(0);
  await expect(favorites.getByText("There are no films in this collection yet.")).toBeVisible();
});

test("switching accounts discards an unconfirmed profile photo", async ({ context, page }) => {
  const state = await fixture(context);
  await login(page);
  await page.locator('input[type="file"]').first().setInputFiles(await picture(page));
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Publish" })).toBeEnabled();
  const other = await context.newPage();
  await other.goto("/en/email-action/#rewind_action=signup&type=email&token_hash=fixture-next-account");
  await other.getByRole("button", { name: "Confirm email", exact: true }).click();
  await expect(other).toHaveURL(/\/en\/films\/?$/);
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('input[type="file"]').first()).toBeEnabled();
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(0);
  expect(state.writes).toEqual([]);
});

test("a delayed upload from the previous account cannot replace the current account images", async ({ context, page }) => {
  const state = await fixture(context, { hold: true });
  try {
    await login(page);
    await page.locator('input[type="file"]').first().setInputFiles(await picture(page));
    await publish(page);
    await expect.poll(() => state.writes.length).toBe(1);
    const other = await context.newPage();
    await other.goto("/en/email-action/#rewind_action=signup&type=email&token_hash=fixture-next-account");
    await other.getByRole("button", { name: "Confirm email", exact: true }).click();
    await expect(other).toHaveURL(/\/en\/films\/?$/);
    await expect(page.locator('input[type="file"]').first()).toBeEnabled();
    state.release();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("button", { name: "Remove avatar", exact: true })).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: "Avatar updated" })).toHaveCount(0);
    expect(state.writes[0].expectedUserId).toBe("7");
  } finally { state.release(); }
});

import { expect, test } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

const admin = { id: 900010, username: "lola-james", role: "ADMIN", displayName: "Lola James", email: "admin@example.invalid", avatarUrl: "https://admin-user-profile-fixture.invalid/lola-james.png", isActive: true, isHq: false };
const subject = { id: 900020, username: "liza-salvinko", role: "ADMIN", displayName: "Liza Salvinko", email: "liza.salv@gmail.com", avatarUrl: "https://admin-user-profile-fixture.invalid/liza-salvinko.png", isActive: true, isHq: false, createdAt: "2025-06-01T12:00:00Z" };
const overview = {
  stats: { watched: 74, reviews: 37, ratings: 51, watchlist: 28, favorites: 7, comments: 64, likesReceived: 145, followers: 12, customLists: 15 },
  adminHistory: [{ id: 900030, adminId: 900010, action: "UPDATE_ROLE", targetType: "USER", targetId: 900020, metadata: null, createdAt: "2025-10-19T12:00:00Z" }],
};

test("READY Admin User Profile frame renders API-backed identity, actions, history and stats", async ({ page }) => {
  await installHostedAuthFixture(page.context());
  await seedHostedAuthSession(page.context());
  await page.route("https://admin-user-profile-fixture.invalid/**", async route => {
    const filename = basename(new URL(route.request().url()).pathname);
    const image = await readFile(resolve(process.cwd(), "tests/e2e/fixtures/admin-user-profile-figma", filename));
    await route.fulfill({ contentType: "image/png", body: image });
  });
  await page.route("**/api/users/me", route => route.fulfill({ json: admin }));
  await page.route("**/api/auth/csrf", route => route.fulfill({ json: { token: "admin-user-profile-figma" } }));
  await page.route("**/api/auth/refresh", route => route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/notifications/unread-count", route => route.fulfill({ json: { count: 0 } }));
  await page.route("**/api/admin/users/900020", route => route.fulfill({ json: subject }));
  await page.route("**/api/admin/users/900020/overview", route => route.fulfill({ json: overview }));

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/en/admin?view=user-profile&user=900020");
  const profile = page.locator("main > section[aria-label='User profile']");
  await expect(profile).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("heading", { name: "Lola James" })).toBeVisible();
  await expect(profile.getByRole("heading", { name: "Liza Salvinko" })).toBeVisible();
  const heroAvatar = page.locator("main > header div[class*='avatar'] img");
  const subjectAvatar = page.locator("#admin-user-profile img[class*='detailAvatar']");
  await expect(heroAvatar).toBeVisible();
  await expect(subjectAvatar).toBeVisible();
  for (const avatar of [heroAvatar, subjectAvatar]) {
    await expect.poll(() => avatar.evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
  }
  await expect(heroAvatar).toHaveAttribute("src", /lola-james\.png/);
  await expect(subjectAvatar).toHaveAttribute("src", /liza-salvinko\.png/);
  await expect(profile.getByText("liza.salv@gmail.com")).toBeVisible();
  await expect(profile.getByRole("combobox", { name: "Role: Liza Salvinko" })).toHaveValue("ADMIN");
  await expect(profile.getByRole("button", { name: "Block", exact: true })).toBeVisible();
  await expect(profile.getByRole("heading", { name: "Administrator action history" })).toBeVisible();
  await expect(profile.getByRole("heading", { name: "User Activity" })).toBeVisible();
  await expect(profile.getByText("74", { exact: true })).toBeVisible();
  await expect(profile.getByText("37", { exact: true })).toBeVisible();
  await expect(profile.getByRole("button", { name: "Close" })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));

  const anchors = await page.evaluate(() => {
    const rect = (element: Element | null) => { if (!element) return null; const box = element.getBoundingClientRect(); return { x: box.x, y: box.y, width: box.width, height: box.height }; };
    const card = document.querySelector("#admin-user-profile");
    return {
      hero: rect(document.querySelector("main > header")),
      avatar: rect(document.querySelector("main > header div[class*='avatar']")),
      heroTitle: rect(document.querySelector("#admin-dashboard-title")),
      subtitle: rect(document.querySelector("main > header [class*='identity'] > p")),
      navigation: rect(document.querySelector("main > header nav")),
      panel: rect(document.querySelector("#admin-user-profile")),
      history: rect(document.querySelector("#admin-user-history")?.parentElement ?? null),
      activity: rect(document.querySelector("#admin-user-stats")?.parentElement ?? null),
      cardTitle: rect(card?.querySelector("h3") ?? null),
      closeButton: rect(card?.querySelector("h3")?.parentElement?.parentElement?.querySelector(":scope > button") ?? null),
      columns: Array.from(card?.querySelectorAll("[class*=adminProfileColumn]") ?? []).map(rect),
      fields: Array.from(card?.querySelectorAll("[class*=adminProfileField]") ?? []).map(element => ({
        label: element.querySelector("label")?.textContent?.trim() ?? element.firstElementChild?.textContent?.trim() ?? "",
        box: rect(element),
      })),
      delete: rect(card?.querySelector("[data-admin-user-action=delete]") ?? null),
      block: rect(card?.querySelector("[data-admin-user-action=active]") ?? null),
      footer: rect(document.querySelector("footer")),
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    };
  });
  console.log("ADMIN_USER_PROFILE_FIGMA_GEOMETRY", JSON.stringify(anchors));
  const evidence = resolve(process.cwd(), "../artifacts/visual-audit-20261125/admin-user-profile");
  await mkdir(evidence, { recursive: true });
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); window.scrollTo(0, 0); });
  await page.screenshot({ path: resolve(evidence, "admin-user-profile-en-1440-fixture.png"), fullPage: true });
  expect(anchors.width).toBe(1440);
  expect(anchors.hero?.height).toBe(1020);
  expect(anchors.avatar?.y).toBe(292);
  expect(anchors.avatar?.width).toBe(272);
  expect(Math.abs((anchors.heroTitle?.y ?? 0) - 581)).toBeLessThan(2);
  expect(anchors.navigation?.y).toBe(772);
  expect(anchors.navigation?.width).toBe(752);
  expect(anchors.panel?.y).toBe(1219);
  expect(anchors.panel?.height).toBe(829);
  expect(anchors.cardTitle?.y).toBe(1241);
  expect(anchors.closeButton?.width).toBeGreaterThanOrEqual(60);
  expect(anchors.columns?.[1]?.x).toBe(204);
  expect(Math.abs((anchors.columns?.[2]?.x ?? 0) - 803)).toBeLessThan(3);
  expect(Math.abs((anchors.fields?.[0]?.box.y ?? 0) - 1306)).toBeLessThan(2);
  expect(Math.abs((anchors.fields?.[1]?.box.y ?? 0) - 1429)).toBeLessThan(3);
  expect(Math.abs((anchors.fields?.[2]?.box.y ?? 0) - 1552)).toBeLessThan(3);
  expect(Math.abs((anchors.fields?.[3]?.box.y ?? 0) - 1675)).toBeLessThan(3);
  expect(Math.abs((anchors.delete?.y ?? 0) - 1980)).toBeLessThan(3);
  expect(Math.abs((anchors.block?.y ?? 0) - 1980)).toBeLessThan(3);
  expect(anchors.history?.y).toBe(2133);
  expect(anchors.history?.width).toBe(516);
  expect(anchors.activity?.x).toBe(804);
  expect(anchors.footer?.y).toBe(2794);
  expect(anchors.height).toBe(3059);

  for (const width of [320, 393, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    const responsive = await page.evaluate(() => {
      const profileCard = document.querySelector<HTMLElement>("#admin-user-profile");
      const grid = profileCard?.querySelector<HTMLElement>("[class*=adminProfileColumns]");
      const columns = Array.from(grid?.children ?? []).filter((element): element is HTMLElement => element instanceof HTMLElement);
      const rect = (element: Element | null) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y, right: box.right, width: box.width };
      };
      return {
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: document.documentElement.clientWidth,
        gridColumns: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 0,
        columns: columns.map(rect),
        panel: rect(profileCard),
        deleteButton: rect(profileCard?.querySelector("[data-admin-user-action=delete]" ) ?? null),
        noticeButton: rect(profileCard?.querySelector("button" ) ?? null),
      };
    });
    expect(responsive.documentWidth, `document overflow at ${width}px: ${JSON.stringify(responsive)}`).toBeLessThanOrEqual(width);
    expect(responsive.gridColumns).toBe(width < 768 ? 1 : 2);
    expect(responsive.columns).toHaveLength(2);
    for (const column of responsive.columns) {
      expect(column?.x).toBeGreaterThanOrEqual((responsive.panel?.x ?? 0) - 1);
      expect(column?.right).toBeLessThanOrEqual((responsive.panel?.right ?? width) + 1);
    }
    expect(responsive.deleteButton?.right).toBeLessThanOrEqual((responsive.panel?.right ?? width) + 1);
    expect(responsive.noticeButton?.right).toBeLessThanOrEqual((responsive.panel?.right ?? width) + 1);
  }
  await page.setViewportSize({ width: 393, height: 852 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: resolve(evidence, "admin-user-profile-en-393-fixture.png"), fullPage: true });
});

test("admin user notice and permanent delete require confirmation and target the selected account", async ({ context, page }) => {
  await installHostedAuthFixture(context);
  await seedHostedAuthSession(context);
  const noticeRequests: Array<{ method: string; url: string; body: unknown }> = [];
  const dialogs: string[] = [];
  page.on("dialog", async dialog => { dialogs.push(dialog.message()); await dialog.accept(); });
  await page.route(url => appApiPath(url.pathname) !== "", async route => {
    const request = route.request();
    const pathname = appApiPath(new URL(request.url()).pathname);
    if (pathname === "/api/users/me") return route.fulfill({ json: admin });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "admin-user-actions" } });
    if (pathname === "/api/notifications/unread-count") return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/admin/users/900020" && request.method() === "GET") return route.fulfill({ json: subject });
    if (pathname === "/api/admin/users/900020/overview") return route.fulfill({ json: { ...overview, lastActivityAt: null } });
    if (pathname === "/api/admin/users/900020/notice" && request.method() === "POST") {
      noticeRequests.push({ method: request.method(), url: pathname, body: request.postDataJSON() });
      return route.fulfill({ json: { notificationId: 900040, recipientId: 900020, createdAt: "2026-11-29T12:00:00Z" } });
    }
    if (pathname === "/api/admin/users/900020" && request.method() === "DELETE") {
      noticeRequests.push({ method: request.method(), url: pathname, body: null });
      return route.fulfill({ status: 204, body: "" });
    }
    if (pathname === "/api/admin/users" && request.method() === "GET") return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0, size: 20 } });
    return route.fulfill({ json: {} });
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/en/admin?view=user-profile&user=900020");
  const profile = page.locator("#admin-user-profile");
  await expect(profile).toHaveAttribute("aria-busy", "false");

  const complaintButton = profile.getByRole("button", { name: "Notify about complaint", exact: true });
  await complaintButton.click();
  await expect(page.getByText("Recipient: Liza Salvinko. In-app only; no email or push.")).toBeVisible();
  await page.getByLabel("Title · Українською").fill("Повідомлення про скаргу");
  await page.getByLabel("Message · Українською").fill("Ознайомтеся з правилами спільноти.");
  await page.getByLabel("Title · In English").fill("Complaint notice");
  await page.getByLabel("Message · In English").fill("Please review the community guidelines.");
  const noticeRequest = page.waitForRequest(request => appApiPath(new URL(request.url()).pathname) === "/api/admin/users/900020/notice");
  await page.getByRole("button", { name: "Review and send", exact: true }).click();
  await noticeRequest;
  await expect(page.getByRole("status")).toContainText("Notice sent to this user's REWIND inbox.");
  expect(noticeRequests).toHaveLength(1);
  expect(noticeRequests[0]).toMatchObject({ method: "POST", url: "/api/admin/users/900020/notice", body: {
    reason: "COMPLAINT", titleUk: "Повідомлення про скаргу", bodyUk: "Ознайомтеся з правилами спільноти.",
    titleEn: "Complaint notice", bodyEn: "Please review the community guidelines.",
  } });
  expect(dialogs).toEqual(["Send this complaint notice to Liza Salvinko? It will appear only in this user's REWIND notification inbox."]);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(complaintButton).toBeFocused();

  const deleteButton = profile.getByRole("button", { name: "Delete account permanently", exact: true });
  const deletionRequest = page.waitForRequest(request => request.method() === "DELETE" && appApiPath(new URL(request.url()).pathname) === "/api/admin/users/900020");
  await deleteButton.click();
  await deletionRequest;
  expect(noticeRequests[1]).toEqual({ method: "DELETE", url: "/api/admin/users/900020", body: null });
  expect(dialogs[1]).toContain("Permanently delete this REWIND account and queue its Supabase Auth deletion?");
});

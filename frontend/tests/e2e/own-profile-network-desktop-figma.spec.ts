import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { installHostedAuthFixture, signInHostedFixture } from "./fixtures/hosted-auth";

const owner = { id: 94110, username: "emma-cerys", displayName: "Emma Cerys", role: "USER", email: "emma@example.invalid" };
const profile = {
  ...owner, avatarUrl: null, bannerUrl: null,
  bio: "Obsessed with great directing, bold storytelling, and films that stick with you long after the credits roll.",
  location: "USA", supabaseLinked: false,
  stats: { ratings: 212, reviews: 17, watched: 212, watchlist: 32, favorites: 24 },
  lists: [], recentRatings: [], recentReviews: [],
};
const members = Array.from({ length: 16 }, (_, index) => ({
  id: 94200 + index, username: `member-${index + 1}`, displayName: `Member ${String(index + 1).padStart(2, "0")}`,
  avatarUrl: null, watchedCount: 142 - index, listCount: index % 9, likes: 87 - index,
}));
const followingSourceRows = [
  ["neonframe", "neonframe", 12, 9, 64, 3, 87, null],
  ["filmnoirrr", "filmnoirrr", 25, 18, 102, 6, 20, "filmnoirrr.png"],
  ["rewindmax", "rewindmax", 7, 11, 189, 1, 64, "rewindmax.png"],
  ["leonaskafilm", "leonaskafilm", 3, 6, 189, 2, 17, "leonaskafilm.png"],
  ["Vhsdreams", "vhsdreams", 19, 14, 763, 4, 156, "vhsdreams.png"],
  ["Cinephage", "cinephage", 41, 22, 438, 8, 39, "cinephage.png"],
  ["slowburner", "slowburner", 16, 10, 274, 2, 45, "slowburner.png"],
  ["Framebyframe", "framebyframe", 33, 19, 281, 3, 12, "framebyframe.png"],
  ["arthousekid", "arthousekid", 5, 3, 65, 0, 2, "arthousekid.png"],
  ["Midnighttape", "midnighttape", 21, 15, 123, 3, 18, null],
  ["reelstatic", "reelstatic", 14, 7, 674, 8, 89, "reelstatic.png"],
  ["Cinelost", "cinelost", 28, 20, 341, 3, 68, "cinelost.png"],
  ["neorewatch", "neorewatch", 6, 4, 129, 1, 13, "neorewatch.png"],
  ["Finalcutx", "finalcutx", 47, 31, 864, 10, 123, "finalcutx.png"],
  ["ghostscreen", "ghostscreen", 11, 8, 176, 2, 78, "ghostscreen.png"],
  ["Alex Turn", "alex-turn", 31, 10, 453, 3, 87, "alex-turn.png"],
] as const;
const expectedFollowing = followingSourceRows.map(([name, username, followers, following, watched, lists, likes, avatarFile]) => ({
  name,
  username,
  subtitle: `${followers} followers, following ${following}`,
  watched,
  lists,
  likes,
  hasAvatarImage: Boolean(avatarFile),
}));
const figmaFollowing = followingSourceRows.map(([displayName, username, followerCount, followingCount, watchedCount, listCount, likes, avatarFile], index) => ({
  id: 94200 + index,
  username,
  displayName,
  followerCount,
  followingCount,
  watchedCount,
  listCount,
  likes,
  following: true,
  avatarUrl: avatarFile ? `https://figma-following-fixture.invalid/${avatarFile}` : null,
}));
const sourceRows = [
  ["Alex Turner", "alex-turner", 31, 12, 132, 2, 45, "alex-turner.png"],
  ["mariacine", "mariacine", 18, 9, 144, 1, 19, "mariacine.png"],
  ["daniel.film", "daniel.film", 44, 21, 189, 1, 12, "daniel-film.png"],
  ["sofiavhs", "sofiavhs", 9, 6, 234, 1, 78, "sofiavhs.png"],
  ["Leo Ramirez", "leo-ramirez", 27, 14, 981, 4, 256, null],
  ["noirjames", "noirjames", 52, 29, 120, 8, 12, "noirjames.png"],
  ["emilyframes", "emilyframes", 21, 11, 214, 0, 67, "emilyframes.png"],
  ["lena_arthouse", "lena_arthouse", 7, 4, 455, 6, 163, "lena-arthouse.png"],
  ["arthur.rewind", "arthur.rewind", 16, 8, 211, 1, 72, "arthur-rewind.png"],
  ["midnight.milly", "midnight.milly", 34, 18, 101, 1, 24, "midnight-milly.png"],
  ["cinelostia", "cinelostia", 29, 17, 241, 2, 54, "cinelostia.png"],
  ["neo.watch", "neo.watch", 11, 6, 376, 2, 97, "neo-watch.png"],
  ["finalcut.mike", "finalcut.mike", 61, 34, 874, 10, 234, "finalcut-mike.png"],
  ["tomnoir", "tomnoir", 48, 26, 108, 0, 12, "tomnoir.png"],
  ["Mark Ellis", "mark-ellis", 22, 13, 239, 2, 92, null],
  ["kate.reel", "kate.reel", 38, 15, 182, 1, 64, "kate-reel.png"],
] as const;
const figmaFollowers = sourceRows.map(([displayName, username, followerCount, followingCount, watchedCount, listCount, likes, avatarFile], index) => ({
  id: 94300 + index,
  username,
  displayName,
  followerCount,
  followingCount,
  watchedCount,
  listCount,
  likes,
  avatarUrl: avatarFile ? `https://figma-fixture.invalid/${avatarFile}` : null,
}));
const expectedFollowers = sourceRows.map(([name, username, followers, following, watched, lists, likes, avatarFile]) => ({
  name,
  username,
  subtitle: `${followers} followers, following ${following}`,
  watched,
  lists,
  likes,
  hasAvatarImage: Boolean(avatarFile),
}));

test("READY own Following and Followers desktop frames show sixteen metric-backed rows", async ({ page }) => {
  await installHostedAuthFixture(page.context());
  await page.route("https://figma-fixture.invalid/**", route => {
    const fileName = new URL(route.request().url()).pathname.slice(1);
    return route.fulfill({ contentType: "image/png", body: readFileSync(new URL(`./fixtures/own-profile-followers-figma/${fileName}`, import.meta.url)) });
  });
  await page.route("https://figma-following-fixture.invalid/**", route => {
    const fileName = new URL(route.request().url()).pathname.slice(1);
    return route.fulfill({ contentType: "image/png", body: readFileSync(new URL(`./fixtures/own-profile-following-figma/${fileName}`, import.meta.url)) });
  });
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ json: owner });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 204 });
    if (pathname === "/api/profile/me") return route.fulfill({ json: profile });
    if (pathname === "/api/profile/me/social-links") return route.fulfill({ json: [] });
    if (/^\/api\/users\/\d+\/(following|followers)$/.test(pathname)) {
      const rows = pathname.endsWith("/followers") ? figmaFollowers : figmaFollowing;
      return route.fulfill({ json: { content: rows, totalPages: 2, totalElements: 32, number: 0, size: 16 } });
    }
    const followStatus = pathname.match(/^\/api\/users\/(\d+)\/follow-status$/);
    if (followStatus) {
      const person = [...figmaFollowing, ...figmaFollowers].find(member => member.id === Number(followStatus[1]));
      return route.fulfill({ json: person ? { following: person.following ?? false, followers: person.followerCount, followingCount: person.followingCount } : { following: true, followers: 12, followingCount: 9 } });
    }
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0, size: 16 } });
  });

  await signInHostedFixture(page, "en");
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const view of ["following", "followers"] as const) {
    await page.goto(`/en/profile?view=${view}`);
    const section = page.locator(`#profile-${view}`);
    await expect(section).toHaveAttribute("aria-busy", "false");
    await expect(section.locator("[data-network-member-id]")).toHaveCount(16);
    for (const member of members) {
      const row = section.locator(`[data-network-member-id="${(view === "following" ? 94200 : 94300) + (member.id - 94200)}"]`);
      await expect(row.getByRole("group")).toBeVisible();
      await expect(row.getByRole("group").locator("img")).toHaveCount(3);
    }
    if (view === "followers") {
      for (const [index, expected] of expectedFollowers.entries()) {
        const row = section.locator(`[data-network-member-id="${94300 + index}"]`);
        await expect(row.locator("strong")).toHaveText(expected.name);
        await expect(row.getByRole("link").first().locator("span").last()).toHaveText(expected.subtitle);
        const metrics = await row.getByRole("group").locator("span[title]").evaluateAll(items => items.map(item => item.getAttribute("title")));
        expect(metrics).toEqual([`Watched: ${expected.watched}`, `Lists: ${expected.lists}`, `Likes: ${expected.likes}`]);
        const avatar = row.locator("a img");
        if (expected.hasAvatarImage) {
          await expect(avatar).toHaveCount(1);
          await expect.poll(() => avatar.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
        } else {
          await expect(avatar).toHaveCount(0);
          const fallback = row.locator("a [aria-hidden='true']");
          await expect(fallback).toHaveCount(1);
          const silhouette = await fallback.evaluate(element => {
            const before = getComputedStyle(element, "::before");
            const after = getComputedStyle(element, "::after");
            return {
              background: getComputedStyle(element).backgroundColor,
              head: { left: before.left, top: before.top, width: before.width, height: before.height },
              body: { left: after.left, top: after.top, width: after.width, height: after.height },
            };
          });
          expect(silhouette).toEqual({
            background: "rgb(255, 255, 255)",
            head: { left: "24px", top: "13px", width: "32px", height: "32px" },
            body: { left: "-20px", top: "53px", width: "120px", height: "120px" },
          });
        }
      }
    } else {
      for (const [index, expected] of expectedFollowing.entries()) {
        const row = section.locator(`[data-network-member-id="${94200 + index}"]`);
        await expect(row.locator("strong")).toHaveText(expected.name);
        await expect(row.getByRole("link").first().locator("span").last()).toHaveText(expected.subtitle);
        const metrics = await row.getByRole("group").locator("span[title]").evaluateAll(items => items.map(item => item.getAttribute("title")));
        expect(metrics).toEqual([`Watched: ${expected.watched}`, `Lists: ${expected.lists}`, `Likes: ${expected.likes}`]);
        await expect(row.locator('[data-network-action="follow"]')).toHaveAttribute("aria-pressed", "true");
        const avatar = row.locator("a img");
        if (expected.hasAvatarImage) {
          await expect(avatar).toHaveCount(1);
          await expect.poll(() => avatar.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
        } else {
          await expect(avatar).toHaveCount(0);
          await expect(row.locator("a [aria-hidden='true']")).toHaveCount(1);
        }
      }
    }
    await expect(section.getByRole("navigation")).toBeVisible();
    const geometry = await page.evaluate((id) => {
      const rect = (element: Element | null) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y + window.scrollY, width: box.width, height: box.height };
      };
      const section = document.querySelector<HTMLElement>(`#profile-${id}`);
      return {
        heading: rect(section?.querySelector("h2") ?? null),
        firstRow: rect(section?.querySelector("[data-network-member-id]") ?? null),
        lastRow: rect(section?.querySelector("[data-network-member-id]:last-child") ?? null),
        firstAvatar: rect(section?.querySelector("[data-network-member-id] a img") ?? null),
        firstIdentity: rect(section?.querySelector("[data-network-member-id] strong") ?? null),
        lastAvatar: rect(section?.querySelector("[data-network-member-id]:last-child a img") ?? null),
        rows: Array.from(section?.querySelectorAll<HTMLElement>("[data-network-member-id]") ?? []).map(row => row.getBoundingClientRect().y + window.scrollY),
        avatars: Array.from(section?.querySelectorAll<HTMLElement>("[data-network-member-id]") ?? []).map(row => {
          const avatar = row.querySelector("a img, a [aria-hidden='true']");
          return avatar ? avatar.getBoundingClientRect().y + window.scrollY : null;
        }),
        pagination: rect(section?.querySelector("nav") ?? null),
        footer: rect(document.querySelector("footer")),
        width: document.documentElement.scrollWidth,
      };
    }, view);
    expect(geometry.width).toBe(1440);
    geometry.rows.forEach((top, index) => expect(top).toBeCloseTo(1529.5 + index * 110, 0));
    expect(geometry.avatars).toHaveLength(16);
    geometry.avatars.forEach((top, index) => expect(top).toBeCloseTo(1529.5 + index * 110, 0));
    if (view === "followers") {
      expect(geometry.firstAvatar?.y).toBeCloseTo(1529.5, 0);
      expect(geometry.firstIdentity?.y).toBeGreaterThanOrEqual(1541);
      expect(geometry.firstIdentity?.y).toBeLessThan(1544);
      expect(geometry.lastAvatar?.y).toBeCloseTo(3179.5, 0);
    }
    console.log(`OWN_PROFILE_${view.toUpperCase()}_FIGMA_GEOMETRY`, JSON.stringify(geometry));
    await page.screenshot({ path: `../artifacts/visual-audit-20261124/profile/rewind-own-${view}-en-desktop-1440.png`, fullPage: true });
  }
});

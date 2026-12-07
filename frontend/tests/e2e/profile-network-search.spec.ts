import { expect, test } from "@playwright/test";
import { installHostedAuthFixture, seedHostedAuthSession } from "./fixtures/hosted-auth";

for (const [view, lang] of [["followers", "en"], ["following", "uk"]] as const) {
  test(`profile ${view} search finds a member from another page`, async ({ page }) => {
    await installHostedAuthFixture(page.context());
    await seedHostedAuthSession(page.context());
    const owner = { id: 510, username: "film-reader", role: "USER" };
    const firstPage = Array.from({ length: 16 }, (_, index) => ({
      id: 600 + index,
      username: `reader-${index}`,
      displayName: `Reader ${index}`,
    }));
    const otherMember = { id: 660, username: "midnight-reels", displayName: "Midnight Reels" };
    let pageResponse: Promise<void> | undefined;
    let failPage = false;
    await page.route(url => url.pathname.startsWith("/api/"), async route => {
      const { pathname, searchParams } = new URL(route.request().url());
      if (pathname === "/api/users/me") return route.fulfill({ json: owner });
      if (pathname === "/api/profile/me") return route.fulfill({ json: {
        ...owner, stats: { ratings: 0, reviews: 0, watched: 0, watchlist: 0, favorites: 0 },
        lists: [], recentRatings: [], recentReviews: [],
      } });
      if (pathname === "/api/profile/me/social-links") return route.fulfill({ json: [] });
      if (pathname === `/api/users/${owner.id}/${view}`) {
        const pageNumber = Number(searchParams.get("page"));
        const query = searchParams.get("q") ?? "";
        if (pageNumber === 1) {
          await pageResponse;
          if (failPage) return route.fulfill({ status: 503, json: {} });
        }
        const matches = [...firstPage, otherMember].filter(member => member.displayName.toLowerCase().includes(query.toLowerCase()));
        return route.fulfill({ json: {
          content: matches.slice(pageNumber * 16, (pageNumber + 1) * 16),
          totalPages: Math.ceil(matches.length / 16), totalElements: matches.length, number: pageNumber, size: 16,
        } });
      }
      return route.fulfill({ json: { content: [], totalPages: 0, totalElements: 0, number: 0, count: 0 } });
    });

    for (const width of [393, 768, 1440]) {
      await page.setViewportSize({ width, height: 852 });
      await page.goto(`/${lang}/profile?view=${view}`);
      const section = page.locator(`#profile-${view}`);
      await expect(section.getByText("Reader 0", { exact: true })).toBeVisible();
      const pager = section.getByRole("navigation");
      const previous = pager.getByRole("button").first();
      const next = pager.getByRole("button").last();
      await next.press("Enter");
      await expect(section.getByText(otherMember.displayName, { exact: true })).toBeVisible();
      await expect(previous).toBeFocused();
      await previous.press("Enter");
      await expect(section.getByText("Reader 0", { exact: true })).toBeVisible();
      await expect(next).toBeFocused();
      const filterButton = page.getByRole("button", { name: lang === "uk" ? "Фільтри" : "Filters", exact: true });
      await expect(filterButton, `Network search at ${width}px`).toBeVisible();
      await filterButton.press("Enter");
      const search = page.getByRole("searchbox", { name: lang === "uk" ? "Пошук користувачів" : "Search users" });
      await expect(search).toBeFocused();
      await search.fill("midnight");
      const result = section.getByText(otherMember.displayName, { exact: true });
      await expect(result).toBeVisible();
      const searchBox = await search.boundingBox();
      const resultBox = await result.boundingBox();
      expect(searchBox!.y + searchBox!.height).toBeLessThan(resultBox!.y);
      await expect(section.getByRole("navigation")).toHaveCount(0);
      await search.press("Escape");
      await expect(filterButton).toBeFocused();
      await expect(section.getByText("Reader 0", { exact: true })).toBeVisible();
      if (width === 1440) {
        let releasePage!: () => void;
        pageResponse = new Promise(resolve => { releasePage = resolve; });
        await next.press("Enter");
        await expect(section).toHaveAttribute("aria-busy", "true");
        await filterButton.focus();
        releasePage();
        await expect(result).toBeVisible();
        await expect(filterButton).toBeFocused();
        await previous.press("Enter");
        await expect(section.getByText("Reader 0", { exact: true })).toBeVisible();
        failPage = true;
        await next.press("Enter");
        const retry = section.getByRole("button", { name: lang === "uk" ? "Спробувати ще" : "Retry", exact: true });
        await expect(retry).toBeFocused();
        failPage = false;
        await retry.press("Enter");
        await expect(result).toBeVisible();
      }
    }
  });
}

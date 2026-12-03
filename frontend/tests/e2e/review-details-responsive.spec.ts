import { expect, test } from "@playwright/test";

test("review keeps complete text, controls and every liked member reachable on phones", async ({ page }, testInfo) => {
  // Browser-only fixtures exercise reflow without changing the live database.
  const content = `${"A detailed review with readable paragraphs and the complete story. ".repeat(12)}\n\n${"ДовгийТекстБезПробілів".repeat(20)}\n\nFinal review paragraph.`;
  const members = Array.from({ length: 14 }, (_, index) => ({
    id: 99101 + index, username: `member-${index}`, displayName: `Member ${index + 1}`, avatarUrl: null,
  }));
  await page.route("**/api/**", route => {
    const pathname = new URL(route.request().url()).pathname;
    if (!pathname.startsWith("/api/")) return route.continue();
    if (pathname === "/api/users/me") return route.fulfill({ json: { id: 99001, username: "review-reader", role: "USER" } });
    if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === "/api/reviews/99001/like-status") return route.fulfill({ json: { liked: false, likes: members.length } });
    if (pathname === "/api/reviews/99001") return route.fulfill({ json: {
      id: 99001, content, rating: 4, createdAt: "2026-10-18T12:30:00Z",
      author: { id: 99002, username: "film-writer", displayName: "Film Writer", avatarUrl: null },
      movie: { id: 99003, title: "A film with a long localized title", releaseDate: "2021-01-01", durationMinutes: 155, ageRating: "12+", photoUrl: null, backdropUrl: null, trailerUrl: "https://example.invalid/trailer" },
      likes: members.length, likedBy: members,
    } });
    return route.fulfill({ status: 404, json: {} });
  });

  for (const locale of ["uk", "en"] as const) {
    for (const width of [320, 393, 480, 768, 1440]) {
      await page.setViewportSize({ width, height: 932 });
      await page.goto(`/${locale}/reviews/99001`);
      const main = page.getByRole("main");
      const body = main.getByText(content, { exact: true });
      const rate = main.getByRole("button", { name: locale === "uk" ? "Оцінити фільм (4/5)" : "Rate film (4/5)", exact: true });
      const community = main.getByRole("region", { name: locale === "uk" ? "Кому сподобався цей огляд" : "Members who liked this review" });
      await expect(main).toHaveAttribute("aria-busy", "false");
      await expect(body).toHaveText(content);
      if (width < 768) {
        const more = main.getByRole("button", { name: locale === "uk" ? "Додаткові дії" : "More options", exact: true });
        await more.click();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(more).toBeFocused();
      } else await expect(rate).toBeVisible();
      await expect(community.getByRole("link")).toHaveCount(members.length);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

      const complete = await body.evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const text = range.getBoundingClientRect();
        const box = element.getBoundingClientRect();
        return { visible: getComputedStyle(element).overflowY, textBottom: text.bottom, boxBottom: box.bottom };
      });
      expect(complete.visible).not.toBe("hidden");
      expect(complete.textBottom).toBeLessThanOrEqual(complete.boxBottom + 1);

      if (width <= 480) {
        const firstMember = community.getByRole("link", { name: members[0].displayName, exact: true });
        await firstMember.focus();
        await expect(firstMember).toBeFocused();
        for (const [index, member] of members.entries()) {
          if (index > 0) await page.keyboard.press("Tab");
          const link = community.getByRole("link", { name: member.displayName, exact: true });
          await expect(link).toBeFocused();
          await expect.poll(() => link.evaluate(element => {
            const box = element.getBoundingClientRect();
            const rail = element.parentElement!.getBoundingClientRect();
            const bottomNav = [...document.querySelectorAll("header nav")].find(nav => getComputedStyle(nav).position === "fixed");
            const visibleBottom = bottomNav?.getBoundingClientRect().top ?? innerHeight;
            return box.left >= rail.left - 1 && box.right <= rail.right + 1 && box.bottom <= visibleBottom;
          }), { message: "keyboard focus scrolls each member fully into view above navigation" }).toBe(true);
        }
      }
      if (locale === "en" && (width === 393 || width === 1440)) await page.screenshot({ path: testInfo.outputPath(`review-${width}-long-content.png`), fullPage: true });
    }
  }
});

test("review detail distinguishes unavailable records from retryable load failures", async ({ page }) => {
  await page.route("**/api/**", route => {
    const pathname = new URL(route.request().url()).pathname;
    if (!pathname.startsWith("/api/")) return route.continue();
    if (pathname === "/api/reviews/99001") return route.fulfill({ status: 404, json: {} });
    if (pathname === "/api/reviews/99002") return route.fulfill({ status: 503, json: {} });
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ status: 404, json: {} });
  });

  await page.goto("/uk/reviews/99001");
  await expect(page.getByRole("heading", { name: "Огляд недоступний" })).toBeVisible();
  await expect(page.getByText("Цей огляд не існує або недоступний.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Спробувати ще" })).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: "Назад до оглядів" })).toHaveAttribute("href", "/uk/reviews");
  await page.goto("/uk/reviews/99001?from=reviews&sort=recent&page=2");
  await expect(page.getByRole("main").getByRole("link", { name: "Назад до оглядів" })).toHaveAttribute("href", "/uk/reviews?sort=recent&page=2");

  await page.goto("/en/reviews/99002");
  await expect(page.getByRole("heading", { name: "Review unavailable" })).toBeVisible();
  await expect(page.getByText("Could not load this review.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
});

test("an unavailable review returns to the search even after another failed Retry", async ({ page }) => {
  let reviewReads = 0;
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ status: 401 });
    if (url.pathname === "/api/reviews/99002") {
      reviewReads++;
      return route.fulfill({ status: 503 });
    }
    if (url.pathname === "/api/search/global") {
      const empty = { content: [], totalElements: 0 };
      return route.fulfill({ json: { films: { ...empty, totalPages: 0, number: 0, size: 12 }, users: empty, lists: empty, reviews: empty, journal: empty, tags: [], people: [] } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/en/reviews/99002?from=search&q=Dune&tab=reviews");
  const main = page.getByRole("main");
  const retry = main.getByRole("button", { name: "Retry", exact: true });
  await retry.click();
  await expect.poll(() => reviewReads).toBe(2);
  await expect(retry).toBeFocused();
  const back = main.getByRole("link", { name: "Search", exact: true });
  await back.click();
  await expect(page).toHaveURL("/en/search?q=Dune&tab=reviews");
});

import { expect, test, type Page, type Route } from "@playwright/test";

async function openReviewThread(page: Page) {
  const author = { id: 4403, username: "reviewer", displayName: "Reviewer", avatarUrl: null };
  const movie = { id: 4401, title: "Retry Movie", releaseDate: "2024-01-01", durationMinutes: 100, photoUrl: null, backdropUrl: null };
  const review = { id: 4402, content: "A short test review.", rating: 4, createdAt: "2026-10-01T12:00:00Z", author, movie, likes: 0, likedBy: [] };
  const own = { id: 4410, reviewId: review.id, userId: 4404, username: "reader", text: "My original comment" };
  const state = { available: true, deletes: 0, posts: 0 };
  const comments = [own];
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/users/me") return route.fulfill({ json: { id: own.userId, username: own.username, role: "USER" } });
    if (path === "/api/auth/csrf") return route.fulfill({ json: { token: "review-draft-fixture" } });
    if (path === "/api/reviews/4402") return route.fulfill({ json: review });
    if (path === "/api/comments/4410" && request.method() === "DELETE") {
      if (++state.deletes === 1) return route.fulfill({ status: 503, json: {} });
      comments.shift();
      return route.fulfill({ status: 204 });
    }
    if (path === "/api/reviews/4402/comments") {
      const post = request.method() === "POST";
      if (post) state.posts++;
      if (!state.available) return route.fulfill({ status: 404, json: { message: "Review not found" } });
      if (post) {
        const reply = { ...own, id: 4411, text: request.postDataJSON().text };
        comments.push(reply);
        return route.fulfill({ json: reply });
      }
      return route.fulfill({ json: { content: comments, number: 0, totalPages: 1, totalElements: comments.length } });
    }
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/en/reviews/4402");
  const thread = page.getByRole("region", { name: "Comments", exact: true });
  await thread.getByRole("button", { name: "Show comments" }).click();
  await expect(thread.getByText(own.text)).toBeVisible();
  const draft = thread.getByLabel("Your comment");
  await draft.fill("Keep this draft");
  return { thread, state, draft };
}

for (const action of ["read", "post"] as const) {
  test(`unavailable review during ${action} hides stale comments and preserves the draft`, async ({ page }) => {
    const { thread, state, draft } = await openReviewThread(page);
    state.available = false;
    if (action === "read") {
      await thread.getByRole("button", { name: "Hide comments" }).click();
      await thread.getByRole("button", { name: "Show comments" }).click();
    } else await thread.getByRole("button", { name: "Send", exact: true }).press("Enter");
    const alert = thread.getByRole("alert");
    await expect(alert).toContainText("This review does not exist or is unavailable.");
    for (const width of [360, 320]) {
      await page.setViewportSize({ width, height: 640 });
      const box = (await alert.boundingBox())!;
      for (const child of [alert.locator("p"), alert.getByRole("button")]) {
        const bounds = (await child.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(box.x);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(Math.min(width, box.x + box.width) - 10);
        expect(bounds.y).toBeGreaterThanOrEqual(box.y);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(box.y + box.height);
      }
    }
    await expect(thread.getByText("My original comment")).toHaveCount(0);
    await expect(draft).toHaveValue("Keep this draft");
    state.available = true;
    await alert.getByRole("button", { name: "Retry" }).press("Enter");
    await expect(thread.getByText("My original comment")).toBeVisible();
    await expect(draft).toHaveValue(action === "read" ? "Keep this draft" : "");
    expect(state.posts).toBe(action === "read" ? 0 : 2);
  });
}

test("review comment delete failure focuses Retry and returns to the thread after success", async ({ page }) => {
  const { thread, state, draft } = await openReviewThread(page);
  await thread.getByRole("button", { name: "Delete comment" }).press("Enter");
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete comment" }).press("Enter");
  const retry = thread.getByRole("alert").getByRole("button", { name: "Retry" });
  await expect(retry).toBeFocused();
  await expect(retry).toBeInViewport({ ratio: 1 });
  await retry.press("Enter");
  await expect(thread.getByText("No comments yet.")).toBeVisible();
  await expect(thread.locator("[data-comments-panel]")).toBeFocused();
  await expect(draft).toHaveValue("Keep this draft");
  expect(state.deletes).toBe(2);
});

test("posting from an earlier review comment page confirms the send and preserves pagination", async ({ page }) => {
  const review = {
    id: 4402, content: "A short test review.", rating: 4, createdAt: "2026-10-01T12:00:00Z",
    author: { id: 4403, username: "reviewer", displayName: "Reviewer", avatarUrl: null },
    movie: { id: 4401, title: "Retry Movie", releaseDate: "2024-01-01", durationMinutes: 100, photoUrl: null, backdropUrl: null },
    likes: 0, likedBy: [],
  };
  const existing = { id: 4410, reviewId: review.id, userId: 4403, username: "reviewer", text: "First page comment" };
  const firstPage = [existing, ...Array.from({ length: 19 }, (_, index) => ({ ...existing, id: 4411 + index, text: `Earlier comment ${index + 2}` }))];
  const created = { ...existing, id: 4430, userId: 4404, username: "reader", text: "Newest comment" };
  const submissions: unknown[] = [];
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/users/me") return route.fulfill({ json: { id: created.userId, username: created.username, role: "USER" } });
    if (url.pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "comment-page-fixture" } });
    if (url.pathname === `/api/reviews/${review.id}`) return route.fulfill({ json: review });
    if (url.pathname.endsWith("/like-status")) return route.fulfill({ json: { likes: 0, liked: false } });
    if (url.pathname === `/api/reviews/${review.id}/comments`) {
      if (request.method() === "POST") {
        submissions.push(request.postDataJSON().text);
        return submissions.length === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: created });
      }
      const number = Number(url.searchParams.get("page") ?? 0);
      return route.fulfill({ json: { content: number === 0 ? firstPage : [created], number, totalPages: 2, totalElements: 21 } });
    }
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 393, height: 640 });
  await page.goto(`/en/reviews/${review.id}`);
  const thread = page.getByRole("region", { name: "Comments", exact: true });
  await thread.getByRole("button", { name: "Show comments" }).click();
  await expect(thread.getByText(existing.text, { exact: true })).toBeVisible();
  await thread.getByLabel("Your comment").fill(created.text);
  await thread.getByRole("button", { name: "Send", exact: true }).press("Enter");
  const alert = thread.getByRole("alert").filter({ hasText: "Could not add the comment." });
  const retry = alert.getByRole("button", { name: "Retry", exact: true });
  await expect(thread.getByLabel("Your comment")).toHaveValue(created.text);
  await expect(retry).toBeFocused();
  await expect(retry).toBeInViewport({ ratio: 1 });
  await expect(alert).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  await expect(thread.getByRole("status").filter({ hasText: "Comment sent." })).toBeVisible();
  await expect(thread.getByText(existing.text, { exact: true })).toBeVisible();
  await expect(thread.getByText(created.text, { exact: true })).toHaveCount(0);
  await thread.getByRole("button", { name: "Next", exact: true }).click();
  await expect(thread.getByText(created.text, { exact: true })).toHaveCount(1);
  await expect(thread.getByRole("status").filter({ hasText: "Comment sent." })).toHaveCount(0);
  expect(submissions).toEqual([created.text, created.text]);
});

test("Review comments Retry returns focus after another failure and empty recovery", async ({ page }) => {
  let commentAttempts = 0;
  const movie = { id: 4401, title: "Retry Movie", imdbId: null, shortPlot: null, photoUrl: null, backdropUrl: null, releaseDate: "2024-01-01", durationMinutes: 100, ageRating: null, rating: null, trailerUrl: null, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [], myFlags: null };
  const review = { id: 4402, content: "A short test review.", rating: 4, createdAt: "2026-10-01T12:00:00Z", author: { id: 4403, username: "reviewer", displayName: "Reviewer", avatarUrl: null }, movie, likes: 0, likedBy: [] };
  await page.route(/^https?:\/\/[^/]+\/api\//, async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ status: 401, json: {} });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "comments-retry-focus" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname.includes("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === `/api/reviews/${review.id}`) return route.fulfill({ json: review });
    if (pathname === `/api/reviews/${review.id}/likes`) return route.fulfill({ json: 0 });
    if (pathname === `/api/reviews/${review.id}/comments`) {
      commentAttempts++;
      if (commentAttempts < 3) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { content: [], number: 0, size: 20, totalElements: 0, totalPages: 0 } });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto(`/uk/reviews/${review.id}`);
  const comments = page.getByRole("region", { name: /коментарі/i });
  await comments.getByRole("button", { name: /показати коментарі/i }).click();
  const retry = comments.getByRole("button", { name: /спробувати ще/i });
  await expect(retry).toBeVisible();
  await retry.focus();
  await retry.press("Enter");
  await expect.poll(() => commentAttempts).toBe(2);
  const repeatedRetry = comments.getByRole("button", { name: /спробувати ще/i });
  await expect(repeatedRetry).toBeFocused();
  await expect(repeatedRetry).toBeEnabled();
  await repeatedRetry.press("Enter");
  await expect.poll(() => commentAttempts).toBe(3);
  const panel = comments.locator("[data-comments-panel]");
  await expect(panel).toBeFocused();
  await expect(panel).toHaveCSS("outline-style", "solid");
  await expect(panel).toContainText("Коментарів поки немає.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
});

test("comment pagination Retry loads the requested page and preserves an edit on return", async ({ page }) => {
  const requestedPages: number[] = [];
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/users/me") return route.fulfill({ json: { id: 4403, username: "reviewer", role: "USER" } });
    if (url.pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (url.pathname === "/api/reviews/4402") return route.fulfill({ json: {
      id: 4402, content: "Review with two pages of comments.", rating: 4, createdAt: "2026-10-01T12:00:00Z",
      author: { id: 4403, username: "reviewer" },
      movie: { id: 4401, title: "Retry Movie" },
      likes: 0, likedBy: [],
    } });
    if (url.pathname === "/api/reviews/4402/comments") {
      const number = Number(url.searchParams.get("page") ?? 0);
      requestedPages.push(number);
      if (number === 1 && requestedPages.length === 2) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: {
        content: [{ id: 4404 + number, reviewId: 4402, userId: 4403, username: "reviewer", text: `Comment from page ${number + 1}.`, createdAt: "2026-10-02T12:00:00Z" }],
        number, size: 20, totalElements: 21, totalPages: 2,
      } });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto("/en/reviews/4402");
  const comments = page.getByRole("region", { name: "Comments", exact: true });
  await comments.getByRole("button", { name: "Show comments" }).click();
  await comments.getByRole("button", { name: "Edit comment", exact: true }).click();
  const editor = comments.getByRole("textbox", { name: "Edit comment", exact: true });
  await editor.fill("Unfinished edit on page one.");
  await comments.getByRole("button", { name: "Next", exact: true }).click();
  const retry = comments.getByRole("button", { name: "Retry", exact: true });
  await retry.press("Enter");
  await expect.poll(() => requestedPages).toEqual([0, 1, 1]);
  await expect(comments.getByText("Comment from page 2.")).toBeVisible();
  await expect(comments.locator("[data-comments-panel]")).toBeFocused();
  await expect(comments.getByLabel("Your comment", { exact: true })).toBeEnabled();
  await comments.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(editor).toHaveValue("Unfinished edit on page one.");
  expect(requestedPages).toEqual([0, 1, 1, 0]);
});

test("Review comment edit Retry restores focus after repeated save failure and successful save", async ({ page }) => {
  await exerciseCommentEdit(page, false);
});

test("cancelling a failed comment edit removes its Retry action", async ({ page }) => {
  await exerciseCommentEdit(page, true);
});

async function exerciseCommentEdit(page: Page, cancelEdit: boolean) {
  const user = { id: 4503, username: "reviewer", role: "USER", displayName: "Reviewer", avatarUrl: null };
  const movie = { id: 4401, title: "Retry Movie", imdbId: null, shortPlot: null, photoUrl: null, backdropUrl: null, releaseDate: "2024-01-01", durationMinutes: 100, ageRating: null, rating: null, trailerUrl: null, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [], myFlags: null };
  const review = { id: 4402, content: "A short test review.", rating: 4, createdAt: "2026-10-01T12:00:00Z", author: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: null }, movie, likes: 0, likedBy: [] };
  let saveAttempts = 0;
  let commentReads = 0;
  let lastSaved = "Original comment text.";
  await page.route(/^https?:\/\/[^/]+\/api\//, async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ json: user });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "comment-edit-retry" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname.includes("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === `/api/reviews/${review.id}`) return route.fulfill({ json: review });
    if (pathname === `/api/reviews/${review.id}/like-status`) return route.fulfill({ json: { liked: false, likes: 0 } });
    if (pathname === `/api/reviews/${review.id}/comments` && route.request().method() === "GET") {
      commentReads++;
      const first = { id: 4404, reviewId: review.id, userId: user.id, username: user.username, userAvatarUrl: null, text: lastSaved, createdAt: "2026-10-02T12:00:00Z", updatedAt: "2026-10-02T12:00:00Z" };
      return route.fulfill({ json: { content: [first, { ...first, id: 4405, text: "Second comment text." }], number: 0, size: 20, totalElements: 2, totalPages: 1 } });
    }
    if (pathname === "/api/comments/4404" && route.request().method() === "PATCH") {
      saveAttempts++;
      if (saveAttempts < 3) return route.fulfill({ status: 503, json: {} });
      lastSaved = route.request().postDataJSON().text;
      return route.fulfill({ json: { id: 4404, reviewId: review.id, userId: user.id, username: user.username, userAvatarUrl: null, text: lastSaved, createdAt: "2026-10-02T12:00:00Z", updatedAt: "2026-10-03T12:00:00Z" } });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto(`/uk/reviews/${review.id}`);
  const comments = page.getByRole("region", { name: /коментарі/i });
  await comments.getByRole("button", { name: /показати коментарі/i }).click();
  const panel = comments.locator("[data-comments-panel]");
  await expect(panel.getByText(lastSaved)).toBeVisible();
  const first = panel.getByRole("listitem").filter({ hasText: "Original comment text." });
  const second = panel.getByRole("listitem").filter({ hasText: "Second comment text." });
  const editor = panel.getByRole("textbox", { name: /редагувати коментар/i });
  await first.getByRole("button", { name: /редагувати коментар/i }).click();
  await editor.fill("Updated after retries.");
  await second.getByRole("button", { name: /редагувати коментар/i }).click();
  await editor.fill("Separate unfinished edit.");
  await first.getByRole("button", { name: /редагувати коментар/i }).click();
  await expect(editor).toHaveValue("Updated after retries.");
  await panel.getByRole("button", { name: /зберегти/i }).click();
  const retry = panel.getByRole("button", { name: /спробувати ще/i });
  await expect(retry).toBeVisible();
  if (cancelEdit) {
    await panel.getByRole("button", { name: "Скасувати", exact: true }).click();
    await expect(retry).toHaveCount(0);
    await expect(panel.getByText("Original comment text.", { exact: true })).toBeVisible();
    await second.getByRole("button", { name: /редагувати коментар/i }).click();
    await expect(editor).toHaveValue("Separate unfinished edit.");
    expect(saveAttempts).toBe(1);
    return;
  }
  await retry.focus();
  await retry.press("Enter");
  await expect.poll(() => saveAttempts).toBe(2);
  const repeatedRetry = panel.getByRole("button", { name: /спробувати ще/i });
  await expect(repeatedRetry).toBeFocused();
  await repeatedRetry.press("Enter");
  await expect.poll(() => saveAttempts).toBe(3);
  await expect(panel).toBeFocused();
  await expect(panel).toContainText("Updated after retries.");
  await second.getByRole("button", { name: /редагувати коментар/i }).click();
  await expect(editor).toHaveValue("Separate unfinished edit.");
  expect(commentReads).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
}

test("review comments cannot be submitted with whitespace-only text", async ({ page }) => {
  const user = { id: 4503, username: "reviewer", role: "USER", displayName: "Reviewer", avatarUrl: null };
  const movie = { id: 4401, title: "Retry Movie", imdbId: null, shortPlot: null, photoUrl: null, backdropUrl: null, releaseDate: "2024-01-01", durationMinutes: 100, ageRating: null, rating: null, trailerUrl: null, genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [], myFlags: null };
  const review = { id: 4402, content: "A short test review.", rating: 4, createdAt: "2026-10-01T12:00:00Z", author: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: null }, movie, likes: 0, likedBy: [] };
  let createRequests = 0;
  await page.route(/^https?:\/\/[^/]+\/api\//, async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/users/me") return route.fulfill({ json: user });
    if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "comment-empty-guard" } });
    if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
    if (pathname.includes("unread-count")) return route.fulfill({ json: { count: 0 } });
    if (pathname === `/api/reviews/${review.id}`) return route.fulfill({ json: review });
    if (pathname === `/api/reviews/${review.id}/comments`) {
      if (route.request().method() === "POST") createRequests++;
      return route.fulfill({ json: { content: [], number: 0, size: 20, totalElements: 0, totalPages: 0 } });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 393, height: 900 });
  await page.goto(`/uk/reviews/${review.id}`);
  const comments = page.getByRole("region", { name: /коментарі/i });
  await comments.getByRole("button", { name: /показати коментарі/i }).click();
  const composer = comments.getByRole("textbox", { name: /ваш коментар/i });
  await expect(composer).toBeVisible();
  await composer.fill("   \n\t ");
  const send = comments.getByRole("button", { name: /надіслати/i });
  await expect(send).toBeDisabled();
  await composer.evaluate(element => (element as HTMLTextAreaElement).form?.requestSubmit());
  await page.waitForTimeout(100);
  expect(createRequests).toBe(0);
  await composer.fill("A useful comment.");
  await expect(send).toBeEnabled();
});

for (const lang of ["uk", "en"] as const) {
  test(`reply restriction keeps the comment draft and recovers through Retry in ${lang}`, async ({ page }) => {
    const user = { id: 7303, username: "commenter", role: "USER", displayName: "Commenter", avatarUrl: null };
    const movie = {
      id: 7301, title: "Reply permissions", imdbId: null, shortPlot: null, photoUrl: null, backdropUrl: null,
      releaseDate: "2024-01-01", durationMinutes: 100, ageRating: null, rating: null, trailerUrl: null,
      genres: [], actors: [], directors: [], producers: [], externalRatings: [], similarMovies: [], myFlags: null,
    };
    const review = { id: 7302, userId: 7304, username: "author", content: "A review with reply permissions.", rating: 4, createdAt: "2026-10-01T12:00:00Z" };
    const reviewDetails = {
      id: review.id, content: review.content, rating: review.rating, createdAt: review.createdAt,
      author: { id: review.userId, username: review.username, displayName: null, avatarUrl: null },
      movie, likes: 0, likedBy: [],
    };
    let postAttempts = 0;
    let savedText = "";
    await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/api/users/me") return route.fulfill({ json: user });
      if (pathname === "/api/auth/csrf") return route.fulfill({ json: { token: "reply-permissions-fixture" } });
      if (pathname === "/api/auth/refresh") return route.fulfill({ status: 401, json: {} });
      if (pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
      if (pathname === `/api/reviews/${review.id}`) return route.fulfill({ json: reviewDetails });
      if (pathname.endsWith("/like-status")) return route.fulfill({ json: { liked: false, likes: 0 } });
      if (pathname === `/api/reviews/${review.id}/comments`) {
        if (route.request().method() === "POST") {
          postAttempts++;
          if (postAttempts <= 2) return route.fulfill({ status: 403, json: { message: "Replies are not allowed for this review" } });
          savedText = route.request().postDataJSON().text;
          return route.fulfill({ json: { id: 7305, reviewId: review.id, userId: user.id, username: user.username, text: savedText } });
        }
        if (!savedText) return route.fulfill({ status: 503, json: {} });
        const content = [{ id: 7305, reviewId: review.id, userId: user.id, username: user.username, text: savedText }];
        return route.fulfill({ json: { content, number: 0, totalElements: content.length, totalPages: content.length ? 1 : 0 } });
      }
      return route.fulfill({ json: [] });
    });

    await page.setViewportSize({ width: lang === "uk" ? 393 : 1440, height: 900 });
    await page.goto(`/${lang}/reviews/${review.id}`);
    const comments = page.getByRole("region", { name: lang === "uk" ? "Коментарі" : "Comments" });
    await comments.getByRole("button", { name: lang === "uk" ? "Показати коментарі" : "Show comments" }).click();
    const loadError = comments.getByRole("alert").filter({ hasText: lang === "uk" ? "Не вдалося завантажити коментарі." : "Could not load comments." });
    await expect(loadError).toBeVisible();
    const composer = comments.getByRole("textbox", { name: lang === "uk" ? "Ваш коментар" : "Your comment" });
    const draft = "This draft survives a permission rejection.";
    await composer.fill(draft);
    await comments.getByRole("button", { name: lang === "uk" ? "Надіслати" : "Send" }).click();
    const message = lang === "uk"
      ? "Автор обмежив коментування цього огляду або заблокував взаємодію."
      : "The author has restricted comments on this review or blocked this interaction.";
    const submitError = comments.getByRole("alert").filter({ hasText: message });
    await expect(submitError).toBeVisible();
    await expect(composer).toHaveValue(draft);
    const retry = submitError.getByRole("button", { name: lang === "uk" ? "Спробувати ще" : "Retry" });
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await expect.poll(() => postAttempts).toBe(2);
    await expect(retry).toBeFocused();
    await expect(composer).toHaveValue(draft);
    await retry.press("Enter");
    await expect.poll(() => postAttempts).toBe(3);
    await expect(comments.getByText(draft, { exact: true })).toBeVisible();
    await expect(composer).toHaveValue("");
    await expect(comments.locator("[data-comments-panel]")).toBeFocused();
    await expect(comments.getByRole("alert")).toHaveCount(0);
    expect(savedText).toBe(draft);
  });
}

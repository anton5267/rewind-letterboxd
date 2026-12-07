export const localizedDynamicPrefixes = ["films", "users", "reviews", "lists/public", "people", "journal"];

const dynamicPage = /^\/(?:uk|en)\/(?:(?:films(?:\/tmdb)?|users|reviews|lists\/public|people\/(?:actor|director|producer|writer))\/[1-9]\d*|journal\/[^/]+)\/?$/;

function escapeHtml(text) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return text.replace(/[&<>"']/g, character => entities[character]);
}

function imageUrl(value) {
  return typeof value === "string" && /^https:\/\/image\.tmdb\.org\/t\/p\/[a-z\d]+\/[\w.-]+$/i.test(value)
    ? value : null;
}

function addMetadata(html, movie, language, canonical) {
  const title = escapeHtml(movie.title.trim()) + " | REWIND";
  const description = typeof movie.overview === "string" ? escapeHtml(movie.overview.trim()) : "";
  const image = imageUrl(movie.posterUrl) ?? imageUrl(movie.backdropUrl);
  const metadata = [
    '<meta name="robots" content="noindex" />',
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:locale" content="${language === "uk" ? "uk_UA" : "en_US"}" />`,
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}" />`,
  ];
  if (description) {
    metadata.push(`<meta name="description" content="${description}" />`,
      `<meta property="og:description" content="${description}" />`);
  }
  if (image) metadata.push(`<meta property="og:image" content="${escapeHtml(image)}" />`);
  return html
    .replace(/<html\s+lang="[^"]*"/i, `<html lang="${language}"`)
    .replace(/<title>[^<]*<\/title>/i, () => `<title>${title}</title>`)
    .replace(/<\/head>/i, () => `${metadata.join("\n")}\n</head>`);
}

export function createTmdbShareWorker(config, fetchMovie = fetch) {
  return {
    async fetch(request, env) {
      const pathname = new URL(request.url).pathname;
      const match = pathname.match(/^\/(uk|en)\/films\/tmdb\/([1-9]\d*)\/?$/);
      const headOnly = request.method === "HEAD";
      const documentRequest = request.method === "GET" || headOnly;
      if (match && documentRequest) {
        request = new Request(request);
        for (const name of ["If-None-Match", "If-Modified-Since", "Range", "If-Range"]) request.headers.delete(name);
      }
      const asset = await env.ASSETS.fetch(request);
      const serveShell = asset.status === 404 && documentRequest
        && asset.headers.get("Content-Type")?.includes("text/html") && dynamicPage.test(pathname);
      if (!match && !serveShell) return asset;

      const headers = new Headers(asset.headers);
      for (const [name, value] of Object.entries(config.headers)) headers.set(name, value);
      const status = serveShell ? 200 : asset.status;
      if (serveShell) headers.set("Cache-Control", "public, max-age=0, must-revalidate");
      const body = headOnly ? null : asset.body;
      const fallback = () => new Response(body, { status, headers });
      if (!match || !documentRequest || (!asset.ok && !serveShell) || !headers.get("Content-Type")?.includes("text/html")) return fallback();
      const [, language, id] = match;
      if (!Number.isSafeInteger(Number(id))) return fallback();

      let movie;
      try {
        const response = await fetchMovie(`${config.apiBase}/tmdb/movies/${id}?language=${language}`, {
          headers: { apikey: config.publishableKey },
          signal: AbortSignal.timeout(1800),
        });
        if (response.status === 404) {
          const error = await response.json();
          if (error?.message === "TMDB movie not found" && error.rewindMovieId == null) {
            headers.set("Cache-Control", "no-store");
            return new Response(body, { status: 404, headers });
          }
        }
        if (!response.ok) return fallback();
        movie = await response.json();
      } catch {
        return fallback();
      }
      if (movie?.tmdbId !== Number(id) || typeof movie.title !== "string" || !movie.title.trim()) return fallback();

      const canonical = new URL(`${language}/films/tmdb/${id}/`, config.site).href;
      const html = headOnly ? null : addMetadata(await asset.text(), movie, language, canonical);
      for (const name of ["Content-Length", "Content-Encoding", "ETag", "Last-Modified"]) headers.delete(name);
      headers.set("Cache-Control", "public, max-age=300");
      return new Response(html, { status, headers });
    },
  };
}

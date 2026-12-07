const siteOrigin = "https://rewind-site-preview.pages.dev";

export default {
  fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const source = new URL(request.url);
    return Response.redirect(`${siteOrigin}${source.pathname}${source.search}`, 302);
  },
};

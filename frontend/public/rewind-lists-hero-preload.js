(() => {
  const scriptUrl = document.currentScript?.src;
  if (!scriptUrl) return;

  const baseUrl = new URL(".", scriptUrl);
  const routePath = window.location.pathname.slice(baseUrl.pathname.length);
  if (!/^(uk|en)\/lists\/discover\/?$/.test(routePath) || new URLSearchParams(window.location.search).has("tag")) return;

  const preload = document.createElement("link");
  preload.rel = "preload";
  preload.as = "image";
  preload.href = new URL("images/search-hero-phone.jpg", baseUrl).href;
  preload.media = "(max-width: 767px)";
  preload.fetchPriority = "high";
  document.head.append(preload);
})();

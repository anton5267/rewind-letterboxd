(() => {
  const scriptUrl = document.currentScript?.src;
  if (!scriptUrl) return;

  const baseUrl = new URL(".", scriptUrl);
  const routePath = window.location.pathname.slice(baseUrl.pathname.length);
  const isListsDiscovery = /^(uk|en)\/lists\/discover\/?$/.test(routePath);
  const isGuestHome = /^(uk|en)\/home\/?$/.test(routePath);
  const isFilmsSearch = /^(uk|en)\/films\/?$/.test(routePath);
  if (!isListsDiscovery && !isGuestHome && !isFilmsSearch) return;
  if (isListsDiscovery && new URLSearchParams(window.location.search).has("tag")) return;

  if (isGuestHome) {
    let hasSupabaseSession = false;
    try {
      hasSupabaseSession = Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index))
        .some(key => key && /^sb-.+-auth-token$/.test(key));
    } catch {
      return;
    }
    if (hasSupabaseSession) return;
  }

  const preload = document.createElement("link");
  preload.rel = "preload";
  preload.as = "image";
  const isMobile = window.matchMedia("(max-width: 767px)").matches;
  const guestHomeImage = isMobile ? "images/home-hero-guest-mobile.webp" : "images/home-hero-guest.webp";
  const filmsSearchImage = isMobile ? "images/search-hero-phone.webp" : "images/search-hero-desktop.webp";
  const heroImage = isGuestHome ? guestHomeImage : isFilmsSearch ? filmsSearchImage : "images/search-hero-phone.webp";
  preload.href = new URL(heroImage, baseUrl).href;
  if ((isListsDiscovery || isFilmsSearch) && isMobile) preload.media = "(max-width: 767px)";
  preload.fetchPriority = "high";
  document.head.append(preload);
})();

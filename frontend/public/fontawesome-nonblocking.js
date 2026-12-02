(() => {
  const stylesheet = document.querySelector("link[data-font-awesome-stylesheet]");
  if (!(stylesheet instanceof HTMLLinkElement)) return;

  const applyStylesheet = () => {
    stylesheet.rel = "stylesheet";
    stylesheet.removeAttribute("as");
  };

  const alreadyDownloaded = performance
    .getEntriesByName(stylesheet.href, "resource")
    .some(entry => entry.responseEnd > 0);

  if (alreadyDownloaded) {
    applyStylesheet();
  } else {
    stylesheet.addEventListener("load", applyStylesheet, { once: true });
  }
})();

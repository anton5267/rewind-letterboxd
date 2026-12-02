(() => {
  const stylesheet = document.querySelector("link[data-font-awesome-stylesheet]");
  if (!(stylesheet instanceof HTMLLinkElement)) return;

  const applyStylesheet = () => {
    if (stylesheet.rel === "stylesheet") return;
    stylesheet.rel = "stylesheet";
    stylesheet.removeAttribute("as");
  };

  stylesheet.addEventListener("load", applyStylesheet, { once: true });
  if (document.readyState === "complete") {
    applyStylesheet();
  } else {
    window.addEventListener("load", applyStylesheet, { once: true });
  }
})();

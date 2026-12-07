// The React entry cannot handle its own network or MIME errors.
(() => {
  const entry = document.querySelector('script[type="module"][src]:not([src*="/@vite/"])');
  const root = document.getElementById("root");
  if (!entry || !root) return;

  const base = new URL(".", document.currentScript.src);
  const storageKey = `rewind:entry-asset-recovery:${base.pathname}`;

  entry.addEventListener("error", () => {
    try {
      const lastAttempt = Number(sessionStorage.getItem(storageKey));
      if (Date.now() - lastAttempt >= 60_000) {
        sessionStorage.setItem(storageKey, String(Date.now()));
        setTimeout(() => location.reload(), 750);
        return;
      }
    } catch {
      // Storage is required to bound automatic reloads across documents.
    }

    const english = /^en(?:\/|$)/.test(location.pathname.slice(base.pathname.length));
    const main = document.createElement("main");
    const heading = document.createElement("h1");
    heading.textContent = english ? "Could not load REWIND" : "Не вдалося завантажити REWIND";
    const reload = document.createElement("button");
    reload.type = "button";
    reload.textContent = english ? "Reload the page" : "Перезавантажити сторінку";
    reload.addEventListener("click", () => location.reload());
    main.append(heading, reload);
    root.replaceChildren(main);
  }, { once: true });
})();

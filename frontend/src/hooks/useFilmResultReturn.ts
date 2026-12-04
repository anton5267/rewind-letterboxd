import { useEffect, useRef, type MouseEvent } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

type FilmResultOrigin = { anchor: string; expanded?: boolean };

// Match the exact history entry so a new search never inherits a prior visit's focus.
const openedResults = new Map<string, FilmResultOrigin>();

export function readFilmResultOrigin(value: unknown): FilmResultOrigin | undefined {
  if (!value || typeof value !== "object" || !("anchor" in value)) return;
  if (typeof value.anchor !== "string"
    || !/^(?:film-result-(?:film|review)|film-credit-(?:actor|director|producer|writer))-\d+$/.test(value.anchor)) return;
  return { anchor: value.anchor, expanded: "expanded" in value && value.expanded === true };
}

export function useFilmResultReturn(ready: boolean) {
  const { key, hash, state } = useLocation();
  const navigationType = useNavigationType();
  const restoredEntry = useRef<string | null>(null);
  const saved = navigationType === "POP" ? openedResults.get(key) : undefined;
  const result = saved ?? readFilmResultOrigin(state?.restoreFilmResult);
  const anchor = result?.anchor;

  useEffect(() => {
    if (!ready || !anchor || (hash && !anchor.startsWith("film-credit-")) || restoredEntry.current === key) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(anchor)
        ?? [...document.querySelectorAll<HTMLAnchorElement>("a[data-return-anchor]")]
          .find(link => link.dataset.returnAnchor === anchor && link.getClientRects().length > 0);
      if (!(target instanceof HTMLAnchorElement) || !target.getClientRects().length) return;
      restoredEntry.current = key;
      const active = document.activeElement;
      if (active !== target && active?.matches('a, button, input, select, textarea, [tabindex]:not([tabindex="-1"])')) return;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [ready, anchor, hash, key]);

  const resultLink = (origin: FilmResultOrigin, source: object, stateKey: "filmResultOrigin" | "personFromFilmCredit" = "filmResultOrigin") => ({
    state: { ...source, [stateKey]: origin },
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      openedResults.delete(key);
      openedResults.set(key, origin);
      if (openedResults.size > 40) {
        const oldest = openedResults.keys().next();
        if (!oldest.done) openedResults.delete(oldest.value);
      }
    },
  });

  return { result, resultLink };
}

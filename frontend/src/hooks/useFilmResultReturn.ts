import { useEffect, useRef, type MouseEvent } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

type FilmResultOrigin = { anchor: string; expanded?: boolean; discoverySearch?: string };

// Match the exact history entry so a new search never inherits a prior visit's focus.
const openedResults = new Map<string, FilmResultOrigin>();
const filmAnchorPattern = /^(?:film-result-(?:film|review)|film-similar|film-credit-(?:actor|director|producer|writer)|filmography-result-(?:person-films|person-(?:actor|director|producer|writer)-\d+-grid))-\d+$/;
const discoveryAnchorPattern = /^discover-(?:film-query|(?:popular-(?:poster|open|title)|recent|crew|review-(?:poster|title|author|avatar|text))-[1-9]\d*)$/;
const publicListAnchorPattern = /^public-list-(?:film-\d+|card-(?:recent|popular|recently-liked|team|featured)-(?:poster|title))-\d+$/;
const tmdbFeaturedAnchorPattern = /^tmdb-featured-(?:poster|title|preview)-\d+$/;
const tmdbCatalogAnchorPattern = /^tmdb-catalog-(?:search|discovery)-(?:poster|title)-\d+$/;
const communityDirectoryAnchorPattern = /^community-directory-member-[1-9]\d*$/;
const reviewFeedAnchorPattern = /^review-feed-result-[1-9]\d*$/;
const globalSearchAnchorPattern = /^global-search-(?:profile|list|review|journal|tag|person-(?:actor|director|producer|writer))-[1-9]\d*$/;

export function readFilmResultOrigin(value: unknown): FilmResultOrigin | undefined {
  if (!value || typeof value !== "object" || !("anchor" in value)) return;
  const { anchor } = value;
  if (typeof anchor === "string" && discoveryAnchorPattern.test(anchor)) {
    const discoverySearch = "discoverySearch" in value && typeof value.discoverySearch === "string"
      ? new URLSearchParams(value.discoverySearch).toString() : "";
    return { anchor, discoverySearch };
  }
  if (typeof anchor !== "string"
    || ![filmAnchorPattern, publicListAnchorPattern, tmdbFeaturedAnchorPattern, tmdbCatalogAnchorPattern, communityDirectoryAnchorPattern, reviewFeedAnchorPattern, globalSearchAnchorPattern].some(pattern => pattern.test(anchor))) return;
  return { anchor, expanded: "expanded" in value && value.expanded === true };
}

export function useFilmResultReturn(ready: boolean, anchorPrefix?: string) {
  const { key, hash, state } = useLocation();
  const navigationType = useNavigationType();
  const restoredEntry = useRef<string | null>(null);
  const saved = navigationType === "POP" ? openedResults.get(key) : undefined;
  const result = saved ?? readFilmResultOrigin(state?.restoreFilmResult);
  const anchor = result?.anchor;

  // Two film URLs can share one mounted page. Back may revisit the same key more than once.
  useEffect(() => { restoredEntry.current = null; }, [key]);

  useEffect(() => {
    if (!ready || !anchor || restoredEntry.current === key) return;
    if (anchorPrefix && !anchor.startsWith(anchorPrefix)) return;
    const returningToTmdbDiscovery = hash === "#tmdb-discovery-panel" && anchor.startsWith("tmdb-catalog-discovery-");
    if (hash && !anchor.startsWith("film-credit-") && !anchor.startsWith("film-similar-") && !anchor.startsWith("filmography-result-")
      && !anchor.startsWith("public-list-") && !anchor.startsWith("tmdb-featured-") && !returningToTmdbDiscovery) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(anchor)
        ?? (anchor.startsWith("film-similar-") ? document.getElementById("similar-title")
          : [...document.querySelectorAll<HTMLAnchorElement>("a[data-return-anchor]")]
            .find(link => link.dataset.returnAnchor === anchor && link.getClientRects().length > 0));
      const searchInput = anchor === "discover-film-query" && target instanceof HTMLInputElement;
      const similarHeading = target instanceof HTMLHeadingElement && target.id === "similar-title";
      if (!(target instanceof HTMLAnchorElement || searchInput || similarHeading) || !target.getClientRects().length) return;
      restoredEntry.current = key;
      const active = document.activeElement;
      // A quick Back can keep WebKit's focus on the panel that contained the tapped result.
      const activeResultPanel = navigationType === "POP" && active?.matches('[role="tabpanel"]') && active.contains(target);
      if (active !== target && !activeResultPanel && active?.matches('a, button, input, select, textarea, [tabindex]:not([tabindex="-1"])')) return;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [ready, anchor, anchorPrefix, hash, key, navigationType]);

  const rememberResult = (origin: FilmResultOrigin) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    // BrowserRouter updates history before the new location renders.
    const historyState = window.history.state;
    const entryKey = typeof historyState?.idx === "number" && typeof historyState.key === "string" ? historyState.key : key;
    openedResults.delete(entryKey);
    openedResults.set(entryKey, origin);
    if (openedResults.size > 40) {
      const oldest = openedResults.keys().next();
      if (!oldest.done) openedResults.delete(oldest.value);
    }
  };
  const resultLink = (origin: FilmResultOrigin, source: object = {}, stateKey: "filmResultOrigin" | "personFromFilmCredit" = "filmResultOrigin") => ({
    state: { ...source, [stateKey]: origin },
    onClick: rememberResult(origin),
  });

  return { result, resultLink, rememberResult };
}

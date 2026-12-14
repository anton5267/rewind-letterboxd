import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { isVisibleRouteMain } from "../layout/isVisibleRouteMain";
import styles from "./RouteTransition.module.css";

function visible(element: HTMLElement) {
  if (element.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  const style = getComputedStyle(element);
  const bounds = element.getBoundingClientRect();
  return style.display !== "none" && style.visibility !== "hidden" && bounds.width > 1 && bounds.height > 1;
}

/** Forward screen navigation starts at its content; native history/anchors stay intact. */
export default function RouteTransition() {
  const location = useLocation();
  const navigationType = useNavigationType();
  // The catalog and TMDB detail screen share a pathname. Filters stay on the same screen.
  const tmdbId = /\/films\/?$/.test(location.pathname)
    ? new URLSearchParams(location.search).get("tmdb") : null;
  const previous = useRef({ pathname: location.pathname, tmdbId });
  const hasReadyScreen = useRef(false);

  useEffect(() => {
    const newScreen = previous.current.pathname !== location.pathname
      || (tmdbId !== null && previous.current.tmdbId !== tmdbId);
    previous.current = { pathname: location.pathname, tmdbId };
    // Initial redirects are still an initial page load. A user PUSH is a new
    // screen even if the first screen's data request has not finished yet.
    const focusNewScreen = newScreen && navigationType !== "POP" && !location.hash
      && (hasReadyScreen.current || navigationType === "PUSH");
    const navigationFocus = document.activeElement;
    let frame = 0;
    let cancelled = false;

    const check = () => {
      frame = 0;
      if (cancelled) return;
      // Layout stamps only the committed route's visible main. Use that semantic
      // marker before reading geometry so busy screens do not force synchronous
      // layout on every mutation while data and suspense fallbacks settle.
      const mains = [...document.querySelectorAll<HTMLElement>("main")].filter(main =>
        main.dataset.rewindRoute === location.pathname
        && !main.matches('[aria-busy="true"]')
        && !main.querySelector('[aria-busy="true"]')
        && isVisibleRouteMain(main));
      if (mains.length !== 1) return;
      const main = mains[0];
      const heading = main.querySelector<HTMLHeadingElement>("h1");
      if (!heading || heading.id === "route-loading-title") {
        return;
      }
      hasReadyScreen.current = true;
      observer.disconnect();
      if (!focusNewScreen) return;
      // Respect focus the visitor moved while the destination was loading,
      // including a control in the shared header outside the new main.
      const activeElement = document.activeElement;
      if (activeElement instanceof HTMLElement && activeElement !== document.body
        && (main.contains(activeElement) || activeElement !== navigationFocus)) return;
      // Error/empty routes may intentionally use a visually hidden h1 to name main.
      const target = visible(heading) ? heading : main;
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.classList.add(styles.focusTarget);
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      target.focus({ preventScroll: true });
    };
    const schedule = () => {
      if (!cancelled && !frame) frame = requestAnimationFrame(() => {
        if (!cancelled) frame = requestAnimationFrame(check);
      });
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["aria-busy", "data-rewind-route", "hidden", "style"] });
    // Let child loading effects and mobile-menu focus restoration settle first.
    schedule();
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [location.key, location.pathname, location.hash, navigationType, tmdbId]);

  return null;
}

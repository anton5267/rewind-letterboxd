import { useLayoutEffect, type MouseEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import LanguageSwitchLink from "../components/LanguageSwitchLink";
import { useLocale } from "../i18n";
import RouteDocumentTitle from "./RouteDocumentTitle";
import { isVisibleRouteMain } from "./isVisibleRouteMain";

const mainContentId = "main-content";

function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
  const main = [...document.querySelectorAll<HTMLElement>("main")].find(isVisibleRouteMain);
  if (!main) return;
  event.preventDefault();
  if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
  main.focus({ preventScroll: true });
  main.scrollIntoView({ block: "start", behavior: "instant" });
}

export default function Layout({
  children,
}: {
  children: ReactNode;
}) {
  const { pathname, search } = useLocation();
  const { t } = useLocale();
  useLayoutEffect(() => {
    const markScreen = () => {
      const mains = [...document.querySelectorAll<HTMLElement>("main")].filter(main =>
        !main.querySelector("#route-loading-title")
        && !main.matches('[aria-busy="true"]')
        && isVisibleRouteMain(main));
      if (mains.length !== 1) return;
      mains[0].dataset.rewindRoute = pathname;
      observer.disconnect();
    };
    // A resolved lazy subtree can still be hidden during its layout-effect pass.
    const observer = new MutationObserver(markScreen);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-busy", "hidden", "style"] });
    const frame = requestAnimationFrame(markScreen);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [pathname, search]);
  return (
    <>
      <RouteDocumentTitle />
      {/* Keep the skip link in WebKit's keyboard order even when regular links are skipped. */}
      <a className="skipToContent" href={`#${mainContentId}`} tabIndex={0} onClick={skipToContent}>{t("skipToMainContent")}</a>
      <Header />
      <span className="skipContentTarget" id={mainContentId} aria-hidden="true" />
      {children}
      <Footer />
      <div className="mobileLanguage"><LanguageSwitchLink /></div>
    </>
  );
}

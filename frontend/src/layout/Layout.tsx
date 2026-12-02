import { useLayoutEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import RouteDocumentTitle from "./RouteDocumentTitle";
import { isVisibleRouteMain } from "./isVisibleRouteMain";

export default function Layout({
  children,
}: {
  children: ReactNode;
}) {
  const { pathname } = useLocation();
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
  }, [pathname]);
  return (
    <>
      <RouteDocumentTitle />
      <Header />
      {children}
      <Footer />
    </>
  );
}

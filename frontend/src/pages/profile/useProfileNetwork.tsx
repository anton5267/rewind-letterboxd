import { useAuth } from "../../context/AuthContext";
import { useLocation } from "react-router-dom";
import { useLocale } from "../../i18n";
import { useState, useRef, useCallback, useLayoutEffect, useEffect } from "react";
import { getFollowing, getFollowers, type NetworkPage } from "../../api/social.api";
import { isPageOutOfRange, getLastPageIndex } from "../../utils/pagination";
import { getPaginationFocusTarget } from "../../utils/paginationFocus";
import { type ProfileRoute } from "./profileRoute";

export function useProfileNetwork({ route }: {
  route: Pick<ProfileRoute, "profileView" | "settingsTab">;
}) {
  const { isAuth, user } = useAuth();
  const location = useLocation();
  const { lang } = useLocale();
  const { profileView, settingsTab } = route;

  const [following, setFollowing] = useState<NetworkPage | null>(null);

  const [followingPage, setFollowingPage] = useState(0);

  const [followingLoading, setFollowingLoading] = useState(false);

  const [followingError, setFollowingError] = useState(false);

  const [followingAttempt, setFollowingAttempt] = useState(0);

  const [followers, setFollowers] = useState<NetworkPage | null>(null);

  const [followersPage, setFollowersPage] = useState(0);

  const [followersLoading, setFollowersLoading] = useState(false);

  const [followersError, setFollowersError] = useState(false);

  const [followersAttempt, setFollowersAttempt] = useState(0);

  const [networkFilterOpen, setNetworkFilterOpen] = useState(false);

  const [networkFilter, setNetworkFilterInput] = useState("");
  const [networkQuery, setNetworkQuery] = useState("");
  const followingQuery = profileView === "following" ? networkQuery : "";
  const followersQuery = profileView === "followers" ? networkQuery : "";

  useEffect(() => {
    const query = networkFilterOpen ? networkFilter.trim() : "";
    if (query === networkQuery) return;
    const updateQuery = () => {
      setNetworkQuery(query);
      setFollowingPage(0);
      setFollowersPage(0);
    };
    if (!query) { updateQuery(); return; }
    const timer = window.setTimeout(updateQuery, 250);
    return () => window.clearTimeout(timer);
  }, [networkFilter, networkFilterOpen, networkQuery]);

  const networkMounted = useRef(false);

  const networkToolbarHeadingRef = useRef<HTMLHeadingElement>(null);

  const networkRequests = useRef({ following: 0, followers: 0 });

  const paginationScope = JSON.stringify([location.key, lang, isAuth, user?.id ?? null, user?.role ?? null, profileView, settingsTab, networkQuery]);
  const networkFocusScope = JSON.stringify([paginationScope, followingPage, followersPage]);

  const currentNetworkFocusScope = useRef(networkFocusScope);

  currentNetworkFocusScope.current = networkFocusScope;

  const networkFocusOrigin = useRef<{ element: HTMLElement; scope: string } | null>(null);

  const pendingNetworkFocus = useRef<{ origin: HTMLElement | null; container?: HTMLElement | null; memberId?: string; action?: "more" | "follow"; target: "member" | "retry" | "page"; sectionId: "profile-following" | "profile-followers"; scope: string; request: number; direction?: "previous" | "next" } | null>(null);

  const changeNetworkPage = (view: "following" | "followers", nextPage: number) => {
    const followingSection = view === "following";
    const page = followingSection ? followingPage : followersPage;
    if (page === nextPage) return;
    const sectionId = followingSection ? "profile-following" : "profile-followers";
    const active = document.activeElement;
    const origin = active instanceof HTMLButtonElement && active.closest("nav")?.closest("section")?.id === sectionId ? active : null;
    pendingNetworkFocus.current = origin ? {
      origin, target: "page", sectionId, scope: paginationScope,
      request: networkRequests.current[view] + 1, direction: nextPage > page ? "next" : "previous",
    } : null;
    if (followingSection) setFollowingPage(nextPage);
    else setFollowersPage(nextPage);
  };

  const refreshNetwork = useCallback(() => {
    const captured = networkFocusOrigin.current;
    const origin = captured?.element;
    const sectionId = origin?.closest("section")?.id;
    const memberId = origin?.closest<HTMLElement>("[data-network-member-id]")?.dataset.networkMemberId;
    const action = origin?.dataset.networkAction;
    pendingNetworkFocus.current = captured?.scope === currentNetworkFocusScope.current && origin && memberId && (action === "more" || action === "follow") &&
      (sectionId === "profile-following" || sectionId === "profile-followers") && (document.activeElement === origin || document.activeElement === document.body)
      ? { origin, memberId, action, target: "member", sectionId, scope: currentNetworkFocusScope.current, request: networkRequests.current[sectionId === "profile-following" ? "following" : "followers"] + 1 } : null;
    setFollowingLoading(true);
    setFollowersLoading(true);
    setFollowingAttempt(value => value + 1);
    setFollowersAttempt(value => value + 1);
  }, []);

  const retryNetwork = (sectionId: "profile-following" | "profile-followers") => {
    const followingSection = sectionId === "profile-following";
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pendingNetworkFocus.current = {
      origin,
      container: origin?.closest<HTMLElement>("section"),
      target: "retry",
      sectionId,
      scope: currentNetworkFocusScope.current,
      request: networkRequests.current[followingSection ? "following" : "followers"] + 1,
    };
    if (followingSection) {
      setFollowingLoading(true);
      setFollowingError(false);
      setFollowingAttempt(value => value + 1);
    } else {
      setFollowersLoading(true);
      setFollowersError(false);
      setFollowersAttempt(value => value + 1);
    }
  };

  useLayoutEffect(() => {
    networkMounted.current = true;
    return () => {
      networkMounted.current = false;
      pendingNetworkFocus.current = null;
      networkFocusOrigin.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const pending = pendingNetworkFocus.current;
    if (pending?.target !== "page" || pending.scope !== paginationScope) pendingNetworkFocus.current = null;
    networkFocusOrigin.current = null;
  }, [networkFocusScope, paginationScope]);

  useEffect(() => {
    const pending = pendingNetworkFocus.current;
    if (!pending) return;
    const followingSection = pending.sectionId === "profile-following";
    const request = networkRequests.current[followingSection ? "following" : "followers"];
    const settled = followingSection ? !followingLoading && (followingError || following !== null) : !followersLoading && (followersError || followers !== null);
    if (!settled || (pending.target === "page" ? request < pending.request : request !== pending.request)) return;
    const frame = window.requestAnimationFrame(() => {
      const scope = pending.target === "page" ? paginationScope : currentNetworkFocusScope.current;
      if (!networkMounted.current || pendingNetworkFocus.current !== pending || pending.scope !== scope) return;
      pendingNetworkFocus.current = null;
      if (networkRequests.current[followingSection ? "following" : "followers"] !== request) return;
      if (document.activeElement !== document.body && document.activeElement !== pending.origin) return;
      const section = pending.target === "retry" ? pending.container : document.getElementById(pending.sectionId);
      if (pending.target === "page") {
        const mobileTitle = networkToolbarHeadingRef.current;
        const heading = mobileTitle?.getClientRects().length ? mobileTitle : section?.querySelector<HTMLElement>("h2");
        const target = getPaginationFocusTarget(section ?? null, pending.direction ?? "previous")
          ?? section?.querySelector<HTMLButtonElement>("[data-retry-button]:not(:disabled)") ?? heading;
        if (target === heading && heading) heading.tabIndex = -1;
        target?.focus({ preventScroll: true });
        return;
      }
      if (pending.target === "retry") {
        const error = followingSection ? followingError : followersError;
        const mobileTitle = networkToolbarHeadingRef.current;
        const mobileBounds = mobileTitle?.getBoundingClientRect();
        const target = error
          ? section?.querySelector<HTMLButtonElement>("[data-retry-button]:not(:disabled)")
          : mobileBounds && mobileBounds.width > 1 && mobileBounds.height > 1 ? mobileTitle : section?.querySelector<HTMLElement>("h2");
        if (target && !target.hasAttribute("tabindex") && !target.matches("button, a, input, select, textarea")) target.tabIndex = -1;
        target?.focus();
        return;
      }
      const row = Array.from(section?.querySelectorAll<HTMLElement>("[data-network-member-id]") ?? []).find(item => item.dataset.networkMemberId === pending.memberId);
      const action = row?.querySelector<HTMLButtonElement>(`[data-network-action="${pending.action}"]:not(:disabled)`);
      const mobileTitle = networkToolbarHeadingRef.current;
      const mobileBounds = mobileTitle?.getBoundingClientRect();
      const target = action?.getClientRects().length ? action : mobileBounds && mobileBounds.width > 1 && mobileBounds.height > 1 ? mobileTitle : section?.querySelector<HTMLElement>("h2");
      if (target) {
        if (!target.hasAttribute("tabindex") && !target.matches("button, a, input, select, textarea")) target.tabIndex = -1;
        target.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [following, followingError, followingLoading, followers, followersError, followersLoading, networkFocusScope, paginationScope]);

  useEffect(() => {
    if (!isAuth || !user?.id) return;
    let current = true;
    const request = ++networkRequests.current.following;
    const isCurrent = () => current && networkMounted.current && networkRequests.current.following === request;
    setFollowingLoading(true);
    setFollowingError(false);
    setFollowing(null);
    getFollowing(user.id, followingPage, 16, followingQuery)
      .then(({ data }) => {
        if (!isCurrent()) return;
        if (isPageOutOfRange(followingPage, data.totalPages)) {
          setFollowingPage(getLastPageIndex(data.totalPages));
          return;
        }
        setFollowing(data);
      })
      .catch(() => { if (isCurrent()) setFollowingError(true); })
      .finally(() => { if (isCurrent()) setFollowingLoading(false); });
    return () => { current = false; };
  }, [isAuth, user?.id, followingPage, followingAttempt, followingQuery]);

  useEffect(() => {
    if (!isAuth || !user?.id) return;
    let current = true;
    const request = ++networkRequests.current.followers;
    const isCurrent = () => current && networkMounted.current && networkRequests.current.followers === request;
    setFollowers(null); setFollowersLoading(true); setFollowersError(false);
    getFollowers(user.id, followersPage, 16, followersQuery).then(({ data }) => {
      if (!isCurrent()) return;
      if (isPageOutOfRange(followersPage, data.totalPages)) { setFollowersPage(getLastPageIndex(data.totalPages)); return; }
      setFollowers(data);
    }).catch(() => { if (isCurrent()) setFollowersError(true); })
      .finally(() => { if (isCurrent()) setFollowersLoading(false); });
    return () => { current = false; };
  }, [isAuth, user?.id, followersPage, followersAttempt, followersQuery]);

  useEffect(() => {
    setFollowingPage(0);
    setFollowersPage(0);
    setNetworkFilterInput("");
    setNetworkQuery("");
    setNetworkFilterOpen(false);
  }, [user?.id]);

  return {
    followingLoading,
    networkFocusOrigin,
    currentNetworkFocusScope,
    followersLoading,
    networkToolbarHeadingRef,
    following,
    followers,
    followingError,
    retryNetwork,
    followersError,
    refreshNetwork,
    followingPage,
    changeNetworkPage,
    followersPage,
    networkFilterOpen,
    setNetworkFilterOpen: (open: boolean) => {
      setNetworkFilterOpen(open);
      if (!open) setNetworkFilterInput("");
    },
    networkQuery,
    networkFilter,
    setNetworkFilter: setNetworkFilterInput,
  };
}

export type ProfileNetworkModel = ReturnType<typeof useProfileNetwork>;

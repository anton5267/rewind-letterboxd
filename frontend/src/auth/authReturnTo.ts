const returnRoutes = [
  "/profile", "/messages", "/notifications", "/lists", "/films", "/search",
  "/home", "/films/discover", "/lists/discover", "/reviews", "/journal", "/community", "/community/reviewers",
] as const;

/** Accept only explicitly allowed local route paths from React Router state. */
export function getAuthReturnTo(state: unknown, localizePath: (route: string) => string): string | null {
  if (typeof state !== "object" || state === null || !("returnTo" in state)) return null;
  const { returnTo } = state;
  if (typeof returnTo !== "string" || returnTo.length > 2048 || /[\u0000-\u001f\u007f\\]/.test(returnTo)) return null;

  const pathname = returnTo.split(/[?#]/, 1)[0].replace(/\/$/, "");
  if (returnRoutes.some(route => pathname === localizePath(route).replace(/\/$/, ""))) return returnTo;

  const recordRoutes = ["/users", "/films", "/films/tmdb", "/reviews", "/lists/public"] as const;
  return recordRoutes.some(route => {
    const prefix = `${localizePath(route).replace(/\/$/, "")}/`;
    return pathname.startsWith(prefix) && /^[1-9]\d*$/.test(pathname.slice(prefix.length));
  }) ? returnTo : null;
}

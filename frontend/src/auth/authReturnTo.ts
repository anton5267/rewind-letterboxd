const returnRoutes = ["/profile", "/messages", "/notifications", "/lists", "/films", "/search"] as const;

/** Accept only explicitly allowed local route paths from React Router state. */
export function getAuthReturnTo(state: unknown, localizePath: (route: string) => string): string | null {
  if (typeof state !== "object" || state === null || !("returnTo" in state)) return null;
  const { returnTo } = state;
  if (typeof returnTo !== "string" || returnTo.length > 2048 || /[\u0000-\u001f\u007f\\]/.test(returnTo)) return null;

  const pathname = returnTo.split(/[?#]/, 1)[0];
  return returnRoutes.map(localizePath).some(path => pathname === path || pathname === `${path}/`)
    ? returnTo
    : null;
}

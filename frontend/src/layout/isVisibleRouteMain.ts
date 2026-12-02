/** Check CSS visibility through ancestors without forcing a layout measurement. */
export function isVisibleRouteMain(main: HTMLElement) {
  if (main.closest('[hidden], [inert], [aria-hidden="true"], details:not([open])')) return false;

  for (let ancestor: HTMLElement | null = main; ancestor; ancestor = ancestor.parentElement) {
    const style = getComputedStyle(ancestor);
    if (style.display === "none" || style.visibility === "hidden") return false;
  }

  return true;
}

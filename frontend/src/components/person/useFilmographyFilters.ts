import { useLocation, useSearchParams } from "react-router-dom";

type Filter = "sort" | "genreId" | "decade" | "expanded";
const sortOptions = ["newest", "oldest", "rating", "title"];

export function useFilmographyFilters(sectionId?: string) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const key = (filter: Filter) => sectionId ? `${sectionId}-${filter}` : filter;
  const get = (filter: Filter) => params.get(key(filter)) ?? "";
  const sort = get("sort");
  const genreId = get("genreId");
  const genreNumber = Number(genreId);
  const decade = get("decade");
  const expanded = get("expanded") === "1";

  const update = (changes: Partial<Record<Filter, string | ((value: string) => string)>>) => {
    // BrowserRouter updates the URL synchronously, before React renders the new filters.
    const next = new URLSearchParams(window.location.search);
    const previous = next.toString();
    for (const [filter, change] of Object.entries(changes)) {
      const name = key(filter as Filter);
      const value = typeof change === "function" ? change(next.get(name) ?? "") : change;
      if (value) next.set(name, value);
      else next.delete(name);
    }
    if (next.toString() !== previous) setParams(next, { state });
  };

  return {
    sort: sortOptions.includes(sort) ? sort : "newest",
    genreId: /^\d+$/.test(genreId) && genreNumber > 0 && genreNumber <= 2_147_483_647 ? genreId : "",
    decade: /^\d{3}0$/.test(decade) ? decade : "",
    expanded,
    setSort: (value: string) => update({ sort: value === "newest" ? "" : value, expanded: "" }),
    setGenreId: (value: string) => update({ genreId: value, expanded: "" }),
    setDecade: (value: string) => update({ decade: value, expanded: "" }),
    toggleExpanded: () => update({ expanded: value => value === "1" ? "" : "1" }),
    reset: () => update({ genreId: "", decade: "", expanded: "" }),
  };
}

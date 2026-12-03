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

  const update = (changes: Partial<Record<Filter, string>>) => {
    const next = new URLSearchParams(params);
    for (const [filter, value] of Object.entries(changes)) {
      const name = key(filter as Filter);
      if (value) next.set(name, value);
      else next.delete(name);
    }
    if (next.toString() !== params.toString()) setParams(next, { state });
  };

  return {
    sort: sortOptions.includes(sort) ? sort : "newest",
    genreId: /^\d+$/.test(genreId) && genreNumber > 0 && genreNumber <= 2_147_483_647 ? genreId : "",
    decade: /^\d{3}0$/.test(decade) ? decade : "",
    expanded,
    setSort: (value: string) => update({ sort: value === "newest" ? "" : value, expanded: "" }),
    setGenreId: (value: string) => update({ genreId: value, expanded: "" }),
    setDecade: (value: string) => update({ decade: value, expanded: "" }),
    toggleExpanded: () => update({ expanded: expanded ? "" : "1" }),
    reset: () => update({ genreId: "", decade: "", expanded: "" }),
  };
}

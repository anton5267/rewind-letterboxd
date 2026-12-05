export interface ResponsiveTmdbImage {
  src: string;
  srcSet: string;
}

export function getTmdbPreviewBackdrop(source: string, width: 780 | 1280): string {
  return source.replace(/^(https:\/\/image\.tmdb\.org\/t\/p\/)original\//i, `$1w${width}/`);
}

/** Build responsive poster candidates only for TMDB's standard 500px image URLs. */
export function getResponsiveTmdbPoster(source: string): ResponsiveTmdbImage | null {
  const match = source.match(/^(https:\/\/image\.tmdb\.org\/t\/p\/)w500\/([^?#]+)([?#].*)?$/i);
  if (!match) return null;

  const [, prefix, path, suffix = ""] = match;
  return {
    src: `${prefix}w342/${path}${suffix}`,
    srcSet: [185, 342, 500]
      .map(width => `${prefix}w${width}/${path}${suffix} ${width}w`)
      .join(", "),
  };
}

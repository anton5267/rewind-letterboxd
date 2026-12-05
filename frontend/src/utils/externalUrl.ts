export function safeHttpUrl(value: string | null | undefined): string | null {
  const candidate = value?.trim();
  if (!candidate) return null;

  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export function imdbRatingsUrl(value: string | null | undefined): string | null {
  const id = value?.trim();
  return id && /^tt\d{7,}$/.test(id) ? `https://www.imdb.com/title/${id}/ratings/` : null;
}

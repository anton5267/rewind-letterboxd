import { useState } from "react";
import type { ImgHTMLAttributes, ReactNode } from "react";
import { safeHttpUrl } from "../utils/externalUrl";
import { getResponsiveTmdbPoster } from "../utils/tmdbResponsiveImage";

interface Props extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src?: string | null;
  fallback: ReactNode;
  responsiveTmdbPoster?: boolean;
}

/**
 * Keeps a poster/card surface usable when an external image URL is missing
 * or returns an error. The failed URL is tracked so a later data refresh can
 * still display a new URL without remounting the whole card.
 */
export default function ResilientImage({ src, fallback, onError, responsiveTmdbPoster = false, ...props }: Props) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const safeSource = safeHttpUrl(src);
  const responsiveSource = responsiveTmdbPoster && safeSource ? getResponsiveTmdbPoster(safeSource) : null;

  if (!safeSource || failedSource === safeSource) return <>{fallback}</>;

  return (
    <img
      {...props}
      src={responsiveSource?.src ?? safeSource}
      srcSet={responsiveSource?.srcSet ?? props.srcSet}
      onError={event => {
        setFailedSource(safeSource);
        onError?.(event);
      }}
    />
  );
}

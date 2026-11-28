import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface Lot {
  id: string;
  name: string;
  /** The picture shown large */
  image: string;
  /** The same picture, small */
  thumbnail: string;
  /** Already formatted: "0.137 ETH" */
  price: string;
  /** The collection the piece belongs to */
  collection: string;
  /** Where the piece's own page is */
  href: string;
}

// How long one piece stays on show: the duration of the timer line under its thumbnail
const SECONDS_ON_SHOW = 7;
const SKELETON_THUMBNAILS = 5;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface LotSliderProps {
  lots: Lot[];
  isLoading: boolean;
}

/**
 * Freshly listed pieces shown one at a time, large. The row of thumbnails under the
 * stage picks a piece; left alone, the slider moves on by itself.
 */
export const LotSlider = ({ lots, isLoading }: LotSliderProps) => {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  // Moving on by itself is motion the visitor did not ask for
  const [autoplay] = useState(() => !prefersReducedMotion());

  useEffect(() => {
    const onVisibilityChange = () => setTabHidden(document.hidden);
    onVisibilityChange();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  if (isLoading) {
    return (
      <div aria-hidden="true">
        <Skeleton className="aspect-square w-full rounded-2xl" />
        <div className="mt-3 grid grid-cols-5 gap-2">
          {Array.from({ length: SKELETON_THUMBNAILS }, (_, thumbnail) => (
            <Skeleton key={thumbnail} className="aspect-square w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  const active = lots.at(index) ?? lots.at(0);
  if (!active) return null;

  const activeIndex = lots.indexOf(active);
  const waiting = hovered || focused || tabHidden;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <Link
        to={active.href}
        className="group relative block aspect-square overflow-hidden rounded-2xl border border-border bg-card"
      >
        {lots.map((lot, lotIndex) => (
          <img
            key={lot.id}
            src={lot.image}
            alt={lotIndex === activeIndex ? lot.name : ""}
            aria-hidden={lotIndex === activeIndex ? undefined : true}
            decoding="async"
            referrerPolicy="no-referrer"
            className={cn(
              "absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700 ease-out group-hover:scale-[1.03]",
              lotIndex === activeIndex ? "opacity-100" : "opacity-0",
            )}
          />
        ))}

        {/* Artwork comes in every colour: the caption needs its own dark ground */}
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
        />

        <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4 sm:p-5">
          <span className="min-w-0">
            <span className="block truncate font-display text-xl font-semibold text-white sm:text-2xl">
              {active.name}
            </span>
            <span className="mt-0.5 block truncate text-sm text-white/70">{active.collection}</span>
          </span>
          <span className="shrink-0 rounded-full bg-black/60 px-3.5 py-1.5 text-sm font-semibold tabular-nums text-white">
            {active.price}
          </span>
        </span>

        <span
          aria-hidden="true"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </Link>

      {lots.length > 1 && (
        <ul className="mt-3 grid grid-cols-5 gap-2">
          {lots.map((lot, lotIndex) => {
            const isActive = lotIndex === activeIndex;
            return (
              <li key={lot.id}>
                <button
                  type="button"
                  aria-pressed={isActive}
                  aria-label={`Show ${lot.name}`}
                  onClick={() => setIndex(lotIndex)}
                  className={cn(
                    "relative block aspect-square w-full overflow-hidden rounded-lg border bg-muted transition-[border-color,opacity] duration-300",
                    isActive ? "border-primary" : "border-border opacity-60 hover:opacity-100",
                  )}
                >
                  <img
                    src={lot.thumbnail}
                    alt=""
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  {isActive && autoplay && (
                    <span
                      // A new element for every piece, so the line starts over
                      key={lot.id}
                      aria-hidden="true"
                      onAnimationEnd={() => setIndex((activeIndex + 1) % lots.length)}
                      style={{
                        animation: `lot-timer ${SECONDS_ON_SHOW}s linear forwards`,
                        animationPlayState: waiting ? "paused" : "running",
                      }}
                      className="absolute inset-x-0 bottom-0 h-1 origin-left bg-primary"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

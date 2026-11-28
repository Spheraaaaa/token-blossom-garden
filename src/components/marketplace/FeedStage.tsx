import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { collectionPath, itemPath, toUsd, type FeedItem } from "@/hooks/useMarketFeed";
import { formatAmount, formatUsd, timeAgo } from "@/lib/collectionFormat";
import { cn } from "@/lib/utils";

// How long one lot stays on show: the duration of the timer line under its row
const SECONDS_ON_SHOW = 8;
const LOTS_IN_QUEUE = 4;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Two columns from the lg breakpoint: the piece, and what is said about it
const COLUMNS = "lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]";

/** The full-size picture of the lot on show, laid over its small one once it has loaded */
const SharpPicture = ({ url }: { url: string }) => {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      src={url}
      alt=""
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      className={cn(
        "absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-out",
        loaded ? "opacity-100" : "opacity-0",
      )}
    />
  );
};

const CollectionMark = ({ url }: { url?: string }) => {
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <img
      src={url}
      alt=""
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-7 w-7 shrink-0 rounded-md bg-muted object-cover"
    />
  ) : (
    <span aria-hidden="true" className="h-7 w-7 shrink-0 rounded-md bg-muted" />
  );
};

interface FeedStageProps {
  /** The newest listing of each collection in the feed */
  lots: FeedItem[];
  isLoading: boolean;
  /** Dollar price of one ETH */
  ethUsd?: number;
}

/**
 * The newest listings shown one at a time, large. The stage is lit by the piece on show:
 * its own picture, blurred, lies behind everything. The queue beside it picks a lot; left
 * alone, the stage moves on by itself.
 */
export const FeedStage = ({ lots, isLoading, ethUsd }: FeedStageProps) => {
  const [activeKey, setActiveKey] = useState<string>();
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
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6 lg:p-8" aria-hidden="true">
        <div className={cn("grid gap-6 lg:gap-10", COLUMNS)}>
          <Skeleton className="aspect-square w-full rounded-xl" />
          <div className="flex flex-col">
            <Skeleton className="h-7 w-44" />
            <Skeleton className="mt-4 h-12 w-3/4" />
            <Skeleton className="mt-6 h-10 w-40" />
            <Skeleton className="mt-6 h-12 w-36 rounded-full" />
            <div className="mt-8 space-y-2 lg:mt-auto">
              {Array.from({ length: LOTS_IN_QUEUE }, (_, row) => (
                <Skeleton key={row} className="hidden h-12 w-full lg:block" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const queue = lots.slice(0, LOTS_IN_QUEUE);
  const active = queue.find((lot) => lot.key === activeKey) ?? queue.at(0);
  if (!active) return null;

  const activeIndex = queue.indexOf(active);
  const waiting = hovered || focused || tabHidden;
  const usd = toUsd(active.price, ethUsd);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="relative isolate overflow-hidden rounded-2xl border border-border bg-card"
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        {queue.map(
          (lot) =>
            lot.imageUrl && (
              <img
                key={lot.key}
                src={lot.imageUrl}
                alt=""
                decoding="async"
                referrerPolicy="no-referrer"
                className={cn(
                  "absolute inset-0 h-full w-full scale-125 object-cover blur-3xl saturate-150 transition-opacity duration-700 ease-out",
                  lot.key === active.key ? "opacity-45" : "opacity-0",
                )}
              />
            ),
        )}
        {/* Pieces come in every colour: the words beside them need their own dark ground */}
        <div className="absolute inset-0 bg-gradient-to-b from-background/55 to-background/90 lg:bg-gradient-to-r lg:from-background/25 lg:via-background/75 lg:to-background/90" />
      </div>

      <div className={cn("grid gap-6 p-4 sm:p-6 lg:gap-10 lg:p-8", COLUMNS)}>
        <Link
          to={itemPath(active)}
          aria-label={`${active.name}, ${formatAmount(active.price)}`}
          className="group relative block aspect-square self-start overflow-hidden rounded-xl border border-white/10 bg-muted shadow-2xl shadow-black/60"
        >
          {queue.map(
            (lot) =>
              lot.imageUrl && (
                <img
                  key={lot.key}
                  src={lot.imageUrl}
                  alt=""
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className={cn(
                    "absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-out",
                    lot.key === active.key ? "opacity-100" : "opacity-0",
                  )}
                />
              ),
          )}
          {active.largeImageUrl && <SharpPicture key={active.key} url={active.largeImageUrl} />}

          <span
            aria-hidden="true"
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </Link>

        <div className="flex min-w-0 flex-col">
          {/* A new element for every lot, so the words arrive with their piece */}
          <div key={active.key} className="animate-fade-in">
            <Link
              to={collectionPath(active.slug)}
              className="inline-flex max-w-full items-center gap-2.5 text-sm text-foreground/85 transition-colors hover:text-primary"
            >
              <CollectionMark url={active.collectionImageUrl} />
              <span className="truncate">{active.collectionName}</span>
            </Link>

            <h2 className="mt-4 line-clamp-2 font-display text-3xl font-bold leading-[1.05] text-foreground md:text-5xl">
              {active.name}
            </h2>

            <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-display text-4xl font-semibold tabular-nums text-foreground md:text-5xl">
                {formatAmount(active.price)}
              </span>
              {usd !== undefined && (
                <span className="text-base tabular-nums text-foreground/70">≈ {formatUsd(usd)}</span>
              )}
            </p>
            <p className="mt-2 text-sm tabular-nums text-foreground/70">Listed {timeAgo(active.listedAt)}</p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to={itemPath(active)}
                className="btn-brand group inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold"
              >
                View item
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <Link
                to={collectionPath(active.slug)}
                className="inline-flex items-center rounded-full border border-white/15 px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:border-primary/60 hover:text-primary"
              >
                Open collection
              </Link>
            </div>
          </div>

          {queue.length > 1 && (
            // Pushed to the foot of the column, and never closer to the buttons than its padding
            <div className="mt-8 lg:mt-auto lg:pt-7">
            <ol
              aria-label="Newest listing of each collection"
              className="grid grid-cols-4 gap-2 lg:grid-cols-1 lg:gap-0 lg:divide-y lg:divide-white/10 lg:border-y lg:border-white/10"
            >
              {queue.map((lot, lotIndex) => {
                const isActive = lotIndex === activeIndex;
                return (
                  <li key={lot.key}>
                    <button
                      type="button"
                      aria-pressed={isActive}
                      aria-label={`Show ${lot.name}`}
                      onClick={() => setActiveKey(lot.key)}
                      className={cn(
                        "relative flex w-full items-center gap-3 overflow-hidden rounded-lg text-left transition-opacity duration-300 lg:rounded-none lg:py-2",
                        isActive ? "opacity-100" : "opacity-60 hover:opacity-100",
                      )}
                    >
                      <span
                        className={cn(
                          "relative block aspect-square w-full shrink-0 overflow-hidden rounded-lg border bg-muted lg:w-11",
                          isActive ? "border-primary" : "border-white/10",
                        )}
                      >
                        {lot.imageUrl && (
                          <img
                            src={lot.imageUrl}
                            alt=""
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        )}
                      </span>
                      <span className="hidden min-w-0 flex-1 lg:block">
                        <span className="block truncate text-sm font-medium text-foreground">{lot.name}</span>
                        <span className="block truncate text-xs text-foreground/65">{lot.collectionName}</span>
                      </span>
                      <span className="hidden shrink-0 text-right tabular-nums lg:block">
                        <span className="block text-sm text-foreground">{formatAmount(lot.price)}</span>
                        <span className="block text-xs text-foreground/65">{timeAgo(lot.listedAt)}</span>
                      </span>

                      {isActive && autoplay && (
                        <span
                          aria-hidden="true"
                          onAnimationEnd={() => setActiveKey(queue[(activeIndex + 1) % queue.length].key)}
                          style={{
                            animation: `lot-timer ${SECONDS_ON_SHOW}s linear forwards`,
                            animationPlayState: waiting ? "paused" : "running",
                          }}
                          className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

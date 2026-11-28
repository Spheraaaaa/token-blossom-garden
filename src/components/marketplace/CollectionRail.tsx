import { useState } from "react";
import { Check } from "lucide-react";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { Skeleton } from "@/components/ui/skeleton";
import type { FeedCollection } from "@/hooks/useMarketFeed";
import { formatAmount } from "@/lib/collectionFormat";
import { cn } from "@/lib/utils";

// Two tiles and the edge of a third on a phone, six across on a wide screen
const SLIDE_WIDTH = "pl-3 basis-[46%] sm:basis-1/3 md:basis-1/4 lg:basis-1/5 xl:basis-1/6";
const ARROW =
  "static h-11 w-11 translate-y-0 border-border bg-card hover:border-primary/50 hover:bg-card hover:text-primary";
const SKELETON_TILES = 6;

interface TileProps {
  collection: FeedCollection;
  isActive: boolean;
  onSelect: () => void;
}

const Tile = ({ collection, isActive, onSelect }: TileProps) => {
  const [coverFailed, setCoverFailed] = useState(false);
  const isLoading = collection.count === undefined;
  const isEmpty = collection.count === 0;

  return (
    <button
      type="button"
      aria-pressed={isActive}
      disabled={isEmpty}
      onClick={onSelect}
      className={cn(
        "group relative block aspect-[4/3] w-full overflow-hidden rounded-xl border bg-muted text-left transition-colors duration-300",
        isActive ? "border-primary" : "border-border enabled:hover:border-primary/50",
        isEmpty && "opacity-50",
      )}
    >
      {collection.coverUrl && !coverFailed && (
        <img
          src={collection.coverUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-[:enabled:hover]:scale-105"
        />
      )}
      {/* Pictures come in every colour: the text needs its own dark ground */}
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/10 to-black/85" />

      <span className="absolute inset-x-3 top-2.5 flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-display text-sm font-semibold text-white">{collection.name}</span>
        {isActive && (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="h-3 w-3" aria-hidden="true" />
          </span>
        )}
      </span>

      <span className="absolute inset-x-3 bottom-2.5 flex flex-col gap-0.5 tabular-nums">
        {isLoading ? (
          <>
            <span className="h-4 w-20 animate-pulse rounded bg-white/20" />
            <span className="h-3 w-14 animate-pulse rounded bg-white/20" />
          </>
        ) : isEmpty ? (
          <span className="text-xs text-white/75">Nothing listed lately</span>
        ) : (
          <>
            <span className="text-sm font-semibold text-white">
              {collection.count} just listed
            </span>
            {collection.lowest && <span className="text-xs text-white/75">from {formatAmount(collection.lowest)}</span>}
          </>
        )}
      </span>
    </button>
  );
};

interface CollectionRailProps {
  collections: FeedCollection[];
  /** The collection the wall is narrowed to */
  activeSlug?: string;
  /** Called with nothing when the active collection is pressed again */
  onSelect: (slug?: string) => void;
  isLoading: boolean;
}

/** The collections the feed is pulled from, as a row to pick one out of */
export const CollectionRail = ({ collections, activeSlug, onSelect, isLoading }: CollectionRailProps) => {
  if (!isLoading && collections.length === 0) return null;

  return (
    <Carousel className="w-full" opts={{ align: "start", dragFree: true }}>
      <div className="flex items-end justify-between gap-6">
        <div className="max-w-xl">
          <h2 className="font-display text-2xl font-bold text-foreground md:text-4xl">Where these come from</h2>
          <p className="mt-3 text-muted-foreground">Pick a collection to see only its listings on the wall below.</p>
        </div>
        <div className="hidden shrink-0 items-center gap-3 sm:flex">
          <CarouselPrevious className={ARROW} />
          <CarouselNext className={ARROW} />
        </div>
      </div>

      <CarouselContent className="-ml-3 mt-7">
        {isLoading
          ? Array.from({ length: SKELETON_TILES }, (_, index) => (
              <CarouselItem key={index} className={SLIDE_WIDTH}>
                <Skeleton className="aspect-[4/3] w-full rounded-xl" />
              </CarouselItem>
            ))
          : collections.map((collection) => (
              <CarouselItem key={collection.slug} className={SLIDE_WIDTH}>
                <Tile
                  collection={collection}
                  isActive={collection.slug === activeSlug}
                  onSelect={() => onSelect(collection.slug === activeSlug ? undefined : collection.slug)}
                />
              </CarouselItem>
            ))}
      </CarouselContent>
    </Carousel>
  );
};

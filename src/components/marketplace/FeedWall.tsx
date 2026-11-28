import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bookmark, Grid3x3, LayoutGrid, Search, X } from "lucide-react";
import { FreshCard } from "@/components/marketplace/FreshCard";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { collectionPath, FEED_BATCH, type FeedCollection, type FeedItem } from "@/hooks/useMarketFeed";
import { useShortlist } from "@/hooks/useShortlist";
import { cn } from "@/lib/utils";

type Density = "comfortable" | "compact";

// As many columns as fit
const GRID: Record<Density, string> = {
  comfortable: "grid-cols-[repeat(auto-fill,minmax(150px,1fr))] lg:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]",
  compact: "grid-cols-[repeat(auto-fill,minmax(110px,1fr))] lg:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]",
};

const DENSITIES: { value: Density; label: string; icon: typeof LayoutGrid }[] = [
  { value: "comfortable", label: "Large cards", icon: LayoutGrid },
  { value: "compact", label: "Small cards", icon: Grid3x3 },
];

type Sort = "mix" | "newest" | "price_asc" | "price_desc";

const SORTS: { value: Sort; label: string }[] = [
  // The order the feed is dealt in: the newest of each collection, then the next of each
  { value: "mix", label: "Fresh mix" },
  { value: "newest", label: "Newest first" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
];

interface Band {
  value: string;
  label: string;
  /** Bounds in ETH: from `min` up to, but not including, `max` */
  min?: number;
  max?: number;
}

const BANDS: Band[] = [
  { value: "any", label: "Any" },
  { value: "micro", label: "Under 0.01", max: 0.01 },
  { value: "low", label: "0.01 – 0.1", min: 0.01, max: 0.1 },
  { value: "mid", label: "0.1 – 1", min: 0.1, max: 1 },
  { value: "high", label: "1 and up", min: 1 },
];

const PAGE = 24;
const SKELETON_CARDS = 12;

const pricedInEth = (item: FeedItem) => item.price.symbol === "ETH" || item.price.symbol === "WETH";

const Notice = ({ children, action }: { children: React.ReactNode; action?: { label: string; run: () => void } }) => (
  <div className="rounded-2xl border border-border bg-card px-6 py-14 text-center text-muted-foreground">
    <p className="mx-auto max-w-md">{children}</p>
    {action && (
      <Button variant="outline" className="mt-5 rounded-full border-border px-6" onClick={action.run}>
        {action.label}
      </Button>
    )}
  </div>
);

interface FeedWallProps {
  /** The whole feed, in the order it was dealt */
  items: FeedItem[];
  collections: FeedCollection[];
  /** The collection picked in the row above the wall */
  activeSlug?: string;
  onSelectCollection: (slug?: string) => void;
  isLoading: boolean;
  /** Dollar price of one ETH */
  ethUsd?: number;
  /** What the search box starts with, from the page's address */
  initialQuery?: string;
  hasMoreCollections: boolean;
  isLoadingMore: boolean;
  onLoadMoreCollections: () => void;
}

/**
 * Every item of the feed as a wall of cards, with the ways to narrow it: a search, a
 * price band, an order, and the visitor's own shortlist.
 */
export const FeedWall = ({
  items,
  collections,
  activeSlug,
  onSelectCollection,
  isLoading,
  ethUsd,
  initialQuery = "",
  hasMoreCollections,
  isLoadingMore,
  onLoadMoreCollections,
}: FeedWallProps) => {
  const [query, setQuery] = useState(initialQuery);
  const [bandValue, setBandValue] = useState("any");
  const [sort, setSort] = useState<Sort>("mix");
  const [density, setDensity] = useState<Density>("comfortable");
  const [savedOnly, setSavedOnly] = useState(false);
  const [visible, setVisible] = useState(PAGE);
  const shortlist = useShortlist();

  const needle = query.trim().toLowerCase().replace(/^#/, "");
  const band = BANDS.find((option) => option.value === bandValue) ?? BANDS[0];

  const matches = useMemo(() => {
    const pool = savedOnly ? shortlist.items : items;
    const filtered = pool.filter((item) => {
      if (activeSlug && item.slug !== activeSlug) return false;
      if (
        needle &&
        !item.name.toLowerCase().includes(needle) &&
        !item.collectionName.toLowerCase().includes(needle) &&
        item.identifier !== needle
      ) {
        return false;
      }
      if (band.min !== undefined || band.max !== undefined) {
        // The bands are in ETH: a price in another currency belongs to none of them
        if (!pricedInEth(item)) return false;
        if (band.min !== undefined && item.price.value < band.min) return false;
        if (band.max !== undefined && item.price.value >= band.max) return false;
      }
      return true;
    });

    if (sort === "newest") return [...filtered].sort((a, b) => b.listedAt - a.listedAt);
    if (sort === "price_asc") return [...filtered].sort((a, b) => a.price.value - b.price.value);
    if (sort === "price_desc") return [...filtered].sort((a, b) => b.price.value - a.price.value);
    return filtered;
  }, [items, shortlist.items, savedOnly, activeSlug, needle, band, sort]);

  // A different question starts from the top of its answer
  useEffect(() => setVisible(PAGE), [savedOnly, activeSlug, needle, bandValue, sort]);

  const activeCollection = collections.find((collection) => collection.slug === activeSlug);
  const sources = collections.filter((collection) => (collection.count ?? 0) > 0).length;
  const isFiltered = Boolean(activeSlug) || needle !== "" || bandValue !== "any" || savedOnly;

  const clearFilters = () => {
    setQuery("");
    setBandValue("any");
    setSavedOnly(false);
    onSelectCollection(undefined);
  };

  const heading = savedOnly ? "Your shortlist" : (activeCollection?.name ?? "Everything just listed");
  const count = `${matches.length.toLocaleString("en-US")} ${matches.length === 1 ? "item" : "items"}`;
  const summary = isLoading
    ? "Reading the latest listings…"
    : savedOnly
      ? `${count}, kept in this browser only`
      : isFiltered || sources === 0
        ? count
        : `${count} from ${sources} ${sources === 1 ? "collection" : "collections"}`;

  const shown = matches.slice(0, visible);
  const canAddCollections = hasMoreCollections && !savedOnly && !activeSlug;

  return (
    <div>
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h2 className="truncate font-display text-2xl font-bold text-foreground md:text-4xl">{heading}</h2>
          <p className="mt-3 tabular-nums text-muted-foreground" aria-live="polite">
            {summary}
          </p>
        </div>
        {activeCollection && !savedOnly && (
          <Link
            to={collectionPath(activeCollection.slug)}
            className="group inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary"
          >
            Whole collection
            <ArrowRight
              className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        )}
      </div>

      <div className="mt-7 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, collection or token ID"
            aria-label="Search the listings"
            className="h-10 w-full rounded-full border border-border bg-card pl-11 pr-11 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-primary/60 focus-visible:outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <Select value={sort} onValueChange={(value) => setSort(value as Sort)}>
            <SelectTrigger
              aria-label="Order of the listings"
              className="h-10 min-w-0 flex-1 rounded-full border-border bg-card px-4 text-sm text-foreground lg:w-[200px] lg:flex-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {SORTS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <button
            type="button"
            aria-pressed={savedOnly}
            onClick={() => setSavedOnly(!savedOnly)}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
              savedOnly
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border bg-card text-foreground hover:border-primary/40",
            )}
          >
            <Bookmark className={cn("h-4 w-4", savedOnly && "fill-current")} aria-hidden="true" />
            Shortlist
            {shortlist.items.length > 0 && (
              <span className="rounded-full bg-primary/20 px-1.5 text-xs tabular-nums text-primary">
                {shortlist.items.length}
                <span className="sr-only"> saved</span>
              </span>
            )}
          </button>

          <div role="group" aria-label="Card size" className="hidden gap-1 rounded-full border border-border bg-card p-1 sm:flex">
            {DENSITIES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={density === value}
                aria-label={label}
                title={label}
                onClick={() => setDensity(value)}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full transition-colors",
                  density === value ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        {/* The padding keeps a focused button's outline from being cut off by the scroll box */}
        <div className="-m-1 flex max-w-full items-center gap-3 overflow-x-auto p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span id="price-bands-label" className="shrink-0 text-sm text-muted-foreground">
            Price, ETH
          </span>
          <div
            role="group"
            aria-labelledby="price-bands-label"
            className="flex shrink-0 gap-1 rounded-full border border-border bg-card p-1"
          >
            {BANDS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={option.value === bandValue}
                onClick={() => setBandValue(option.value)}
                className={cn(
                  "whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium tabular-nums transition-colors",
                  option.value === bandValue
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {activeCollection && (
          <button
            type="button"
            onClick={() => onSelectCollection(undefined)}
            aria-label={`Show every collection, not only ${activeCollection.name}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/10 pl-3 pr-2 text-sm text-primary transition-colors hover:bg-primary/15"
          >
            <span className="max-w-[14rem] truncate">{activeCollection.name}</span>
            <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}
        {isFiltered && (
          <button
            type="button"
            onClick={clearFilters}
            className="h-8 px-1 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="mt-6">
        {isLoading ? (
          <div className={cn("grid gap-3", GRID[density])} aria-busy="true">
            {Array.from({ length: SKELETON_CARDS }, (_, index) => (
              <div key={index} className="rounded-xl border border-border bg-card p-2">
                <Skeleton className="aspect-square w-full rounded-lg" />
                <Skeleton className="mx-1 mt-3 h-3 w-20" />
                <Skeleton className="mx-1 mt-2 h-4 w-16" />
                <Skeleton className="mx-1 mb-2 mt-2.5 h-5 w-24" />
              </div>
            ))}
          </div>
        ) : matches.length === 0 ? (
          savedOnly && shortlist.items.length === 0 ? (
            <Notice action={{ label: "Back to the listings", run: () => setSavedOnly(false) }}>
              Nothing on your shortlist yet. Press the bookmark on a piece to keep it here; the list stays in this
              browser.
            </Notice>
          ) : (
            <Notice action={{ label: "Clear filters", run: clearFilters }}>No listings match these filters.</Notice>
          )
        ) : (
          <>
            <div className={cn("grid gap-3", GRID[density])}>
              {shown.map((item) => (
                <FreshCard
                  key={item.key}
                  item={item}
                  ethUsd={ethUsd}
                  saved={shortlist.keys.has(item.key)}
                  onToggleSave={shortlist.toggle}
                />
              ))}
            </div>

            {(visible < matches.length || canAddCollections) && (
              <div className="mt-8 flex justify-center">
                {visible < matches.length ? (
                  <Button
                    variant="outline"
                    className="rounded-full border-border px-6"
                    onClick={() => setVisible(visible + PAGE)}
                  >
                    Show more
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="rounded-full border-border px-6"
                    disabled={isLoadingMore}
                    onClick={onLoadMoreCollections}
                  >
                    {isLoadingMore ? "Reading more collections…" : `Pull from ${FEED_BATCH} more collections`}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

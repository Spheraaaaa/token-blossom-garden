import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { buyListedItem, buyOpenSeaItem, useCollectionHoldings, useRefreshTrading, type Holding } from "@/lib/trading";
import { Check, Grid3x3, LayoutGrid, Plus, Search, SlidersHorizontal, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CollectionBuyBar,
  SWEEP_LIMIT,
  type CartAddition,
  type CartEntry,
} from "@/components/collections/CollectionBuyBar";
import { CollectionFilters } from "@/components/collections/CollectionFilters";
import { PurchaseDialog } from "@/components/collections/PurchaseDialog";
import {
  useCollectionItems,
  useItemById,
  useItemLastSale,
  useItemPrice,
  useItemRarity,
} from "@/hooks/useOpenSeaCollections";
import { useHeldListings } from "@/hooks/useHeldListings";
import { useToast } from "@/hooks/use-toast";
import { formatAmount, formatCount, formatUsd } from "@/lib/collectionFormat";
import {
  impliesListedOnly,
  isPriceSort,
  type Amount,
  type CollectionDetail,
  type CollectionItem,
  type ItemFilters,
  type ItemSort,
} from "@/lib/opensea";
import { cn } from "@/lib/utils";

type Density = "comfortable" | "compact";

// As many columns as fit, so the grid adapts by itself when the filter panel opens
const GRID: Record<Density, string> = {
  comfortable: "grid-cols-[repeat(auto-fill,minmax(150px,1fr))] lg:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]",
  compact: "grid-cols-[repeat(auto-fill,minmax(100px,1fr))] lg:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]",
};

const DENSITIES: { value: Density; label: string; icon: typeof LayoutGrid }[] = [
  { value: "comfortable", label: "Large cards", icon: LayoutGrid },
  { value: "compact", label: "Small cards", icon: Grid3x3 },
];

const SORTS: { value: ItemSort; label: string }[] = [
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "rarity", label: "Rarity: rarest first" },
  { value: "newest", label: "Recently created" },
];

const DEFAULT_FILTERS: ItemFilters = { listedOnly: true, traits: {} };

const SKELETON_CARDS = 12;
const SEARCH_DELAY_MS = 400;

/** "Pudgy Penguin #5026" becomes "#5026": the page already says which collection this is */
const shortItemName = (item: CollectionItem) =>
  item.name.endsWith(`#${item.identifier}`) ? `#${item.identifier}` : item.name;

/** What an item owned on PureNFT costs: its owner's price, or null while it is not for sale */
const holdingPrice = (holding: Holding): Amount | null =>
  holding.forSale ? { value: holding.price, symbol: "ETH" } : null;

/** True once the element has come near the screen; it stays true afterwards */
const useInView = () => {
  const [node, setNode] = useState<Element | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (!node || inView) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setInView(true);
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, inView]);

  return { ref: setNode, inView };
};

interface ItemCardProps {
  item: CollectionItem;
  slug: string;
  contractAddress?: string;
  /** A price that came with the list; null means "known to be unlisted", undefined "ask" */
  knownPrice?: Amount | null;
  /** The signed-in user owns the item on PureNFT: there is nothing for them to buy */
  owned?: boolean;
  listingCurrency: CollectionDetail["listingCurrency"];
  inCart: boolean;
  /** Puts the item into the cart, or takes it out when it is there */
  onToggleCart: (entry: CartEntry) => void;
  onBuyNow: () => void;
}

// The item list has only the picture and the name. Price (outside the cheapest-first
// view), rarity rank and last sale are a request each, made when the card nears the screen.
const ItemCard = ({
  item,
  slug,
  contractAddress,
  knownPrice,
  owned = false,
  listingCurrency,
  inCart,
  onToggleCart,
  onBuyNow,
}: ItemCardProps) => {
  const [imageFailed, setImageFailed] = useState(false);
  const { ref, inView } = useInView();

  const shortName = shortItemName(item);

  const priceLookup = useItemPrice(slug, item.identifier, inView && knownPrice === undefined);
  const rarityLookup = useItemRarity(contractAddress, item.identifier, inView && item.rarityRank === undefined);
  const lastSale = useItemLastSale(contractAddress, item.identifier, inView);

  const price = knownPrice !== undefined ? knownPrice : priceLookup.data;
  const priceIsLoading = knownPrice === undefined && !priceLookup.isError && priceLookup.data === undefined;
  const rarityRank = item.rarityRank ?? rarityLookup.data ?? undefined;

  const usd =
    price && listingCurrency && price.symbol === listingCurrency.symbol
      ? price.value * listingCurrency.usdPrice
      : undefined;

  const body = (
    <>
      <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
        {item.imageUrl && !imageFailed ? (
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">No image</span>
        )}
      </div>

      <div className="px-1 pb-1 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-medium text-foreground" title={item.name}>
            {shortName}
          </p>
          {rarityRank !== undefined && (
            <span
              className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground"
              title={`Rarity rank ${formatCount(rarityRank)}`}
            >
              <span className="sr-only">Rarity rank </span>
              {formatCount(rarityRank)}
            </span>
          )}
        </div>

        <p className="mt-1 flex h-6 items-baseline gap-1.5">
          {priceIsLoading ? (
            <Skeleton className="h-4 w-16 self-center" />
          ) : (
            <>
              <span
                className={cn(
                  "shrink-0 font-display text-base font-semibold tabular-nums",
                  price ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {price ? formatAmount(price) : price === null ? "Not listed" : "—"}
              </span>
              {usd !== undefined && (
                <span className="truncate text-xs tabular-nums text-muted-foreground">≈ {formatUsd(usd)}</span>
              )}
            </>
          )}
        </p>

        {/* The line keeps its height while empty, so cards in a row stay level */}
        <p className="h-4 truncate text-xs tabular-nums text-muted-foreground">
          {lastSale.data && `Last: ${formatAmount(lastSale.data)}`}
        </p>
      </div>
    </>
  );

  // The buttons revealed on hover are also shown while the keyboard's focus is inside the
  // card (not after a mouse click, which would leave them stuck on), and always on touch
  // screens, which have no hover
  const REVEAL =
    "opacity-0 transition-[opacity,transform] duration-200 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 [@media(hover:none)]:opacity-100";

  return (
    <div
      ref={ref}
      className={cn(
        "group relative rounded-xl border bg-card transition-colors",
        inCart
          ? "border-primary/70 ring-1 ring-primary/50"
          : owned
            ? "border-primary/40 hover:border-primary/60"
            : "border-border hover:border-primary/40",
      )}
    >
      <Link
        to={`/collections/${encodeURIComponent(slug)}/${encodeURIComponent(item.identifier)}`}
        className="block rounded-xl p-2"
      >
        {body}
      </Link>

      {/* The owner's own item: a mark of whose it is, and the way to its listing instead of buying */}
      {owned && (
        <div className="pointer-events-none absolute inset-x-2 top-2 aspect-square">
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold leading-5 text-primary-foreground shadow-md shadow-black/30">
            <UserRound className="h-3 w-3" aria-hidden="true" />
            Yours
          </span>
          <div
            className={cn(
              "absolute inset-x-0 bottom-3 flex translate-y-1 justify-center group-hover:translate-y-0 group-has-[:focus-visible]:translate-y-0",
              REVEAL,
              "[@media(hover:none)]:hidden",
            )}
          >
            <Link
              to="/profile?tab=nft"
              className="pointer-events-auto inline-flex h-9 items-center rounded-full border border-white/15 bg-background/90 px-4 text-sm font-semibold text-foreground shadow-md transition-colors hover:border-primary/60 hover:text-primary"
            >
              Manage
            </Link>
          </div>
        </div>
      )}

      {/* Laid over the picture, outside the link: a button cannot sit inside a link */}
      {price && !owned && (
        <div className="pointer-events-none absolute inset-x-2 top-2 aspect-square">
          <button
            type="button"
            aria-pressed={inCart}
            aria-label={inCart ? `Remove ${item.name} from the cart` : `Add ${item.name} to the cart`}
            title={inCart ? "Remove from cart" : "Add to cart"}
            onClick={() =>
              onToggleCart({ identifier: item.identifier, name: shortName, imageUrl: item.imageUrl, price })
            }
            className={cn(
              "pointer-events-auto absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full shadow-md transition-colors",
              inCart
                ? "bg-primary text-primary-foreground"
                : cn("bg-background/85 text-foreground hover:bg-primary hover:text-primary-foreground", REVEAL),
            )}
          >
            {inCart ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          </button>

          <div
            className={cn(
              "absolute inset-x-0 bottom-3 flex translate-y-1 justify-center group-hover:translate-y-0 group-has-[:focus-visible]:translate-y-0",
              REVEAL,
              "[@media(hover:none)]:hidden",
            )}
          >
            <button
              type="button"
              onClick={onBuyNow}
              aria-label={`Buy ${item.name} now`}
              className="btn-brand pointer-events-auto h-9 rounded-full px-4 text-sm font-semibold"
            >
              Buy now
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const Notice = ({ children, action }: { children: React.ReactNode; action?: { label: string; run: () => void } }) => (
  <div className="rounded-2xl border border-border bg-card px-6 py-14 text-center text-muted-foreground">
    <p>{children}</p>
    {action && (
      <Button variant="outline" className="mt-5 rounded-full border-border px-6" onClick={action.run}>
        {action.label}
      </Button>
    )}
  </div>
);

const SkeletonGrid = ({ className, count }: { className: string; count: number }) => (
  <div className={cn("grid gap-3", className)} aria-busy="true">
    {Array.from({ length: count }, (_, index) => (
      <div key={index} className="rounded-xl border border-border bg-card p-2">
        <Skeleton className="aspect-square w-full rounded-lg" />
        <Skeleton className="mx-1 mt-3 h-4 w-16" />
        <Skeleton className="mx-1 mb-2 mt-2 h-5 w-20" />
      </div>
    ))}
  </div>
);

const FilterChip = ({ label, onRemove }: { label: string; onRemove: () => void }) => (
  <button
    type="button"
    onClick={onRemove}
    aria-label={`Remove filter ${label}`}
    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/10 pl-3 pr-2 text-sm text-primary transition-colors hover:bg-primary/15"
  >
    <span className="max-w-[14rem] truncate">{label}</span>
    <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
  </button>
);

export const CollectionItems = ({ collection }: { collection: CollectionDetail }) => {
  const { slug, contractAddress, listingCurrency } = collection;
  const [density, setDensity] = useState<Density>("comfortable");
  const [sort, setSort] = useState<ItemSort>("price_asc");
  const [filters, setFilters] = useState<ItemFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The cart lives on this page only: it is not saved anywhere
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [lastAdded, setLastAdded] = useState<CartAddition>();
  // What the purchase dialog is asking about, while it is open
  const [pendingPurchase, setPendingPurchase] = useState<CartEntry[] | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [lookupId, setLookupId] = useState("");

  const trimmedQuery = query.trim();
  const queryIsTokenId = /^\d+$/.test(trimmedQuery);

  // Wait for a pause in typing: every lookup is two API requests
  useEffect(() => {
    const timer = setTimeout(() => setLookupId(queryIsTokenId ? trimmedQuery : ""), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [trimmedQuery, queryIsTokenId]);

  const list = useCollectionItems(slug, sort, filters);
  const holdings = useCollectionHoldings(slug);
  const refreshTrading = useRefreshTrading();
  const { user } = useSecureAuth();
  const navigate = useNavigate();
  const lookup = useItemById(slug, contractAddress, lookupId);

  const { items: listedItems, prices: listedPrices } = useMemo(() => {
    const seen = new Set<string>();
    const unique: CollectionItem[] = [];
    const merged: Record<string, Amount> = {};
    for (const page of list.data?.pages ?? []) {
      for (const [identifier, price] of Object.entries(page.prices)) {
        if (!(identifier in merged)) merged[identifier] = price;
      }
      for (const item of page.items) {
        if (seen.has(item.identifier)) continue;
        seen.add(item.identifier);
        unique.push(item);
      }
    }
    return { items: unique, prices: merged };
  }, [list.data]);

  // PureNFT's state of an item overrides OpenSea's listing: an item owned here is listed
  // at its owner's price, or not for sale at all (null) until the owner lists it again
  const { baseItems, prices } = useMemo(() => {
    const held = holdings.data;
    if (!held || held.size === 0) return { baseItems: listedItems, prices: listedPrices as Record<string, Amount | null> };

    const overlaid: Record<string, Amount | null> = { ...listedPrices };
    for (const holding of held.values()) overlaid[holding.tokenId] = holdingPrice(holding);

    const listedView = filters.listedOnly || impliesListedOnly(sort, filters);
    // In a price order the items priced on PureNFT leave OpenSea's list here and come
    // back at the place their own price gives them (useHeldListings, below)
    const repositioned = isPriceSort(sort);
    return {
      baseItems: listedItems.filter((item) => {
        const holding = held.get(item.identifier);
        if (!holding) return true;
        return holding.forSale ? !repositioned : !listedView;
      }),
      prices: overlaid,
    };
  }, [listedItems, listedPrices, holdings.data, filters, sort]);

  const items = useHeldListings({
    slug,
    contractAddress,
    sort,
    filters,
    base: baseItems,
    known: listedItems,
    holdings: holdings.data,
    hasMore: Boolean(list.hasNextPage),
    ready: !list.isPending && !list.isPlaceholderData,
  });

  // An item found by its token ID gets the same treatment as the ones in the list
  const lookupHolding = lookup.data ? holdings.data?.get(lookup.data.item.identifier) : undefined;
  const lookupPrice = lookupHolding ? holdingPrice(lookupHolding) : (lookup.data?.price ?? null);

  // A sweep takes the cheapest listed items. Only the cheapest-first view arrives with
  // prices in list order, so only there is there anything to take.
  const sweepCandidates = useMemo<CartEntry[]>(
    () =>
      sort === "price_asc"
        ? items.flatMap((item) => {
            const price = prices[item.identifier];
            return price ? [{ identifier: item.identifier, name: shortItemName(item), imageUrl: item.imageUrl, price }] : [];
          })
        : [],
    [sort, items, prices],
  );

  const cartIds = useMemo(() => new Set(cart.map((entry) => entry.identifier)), [cart]);

  // The sweep control shows a number only while the cart is exactly "the N cheapest":
  // once an item is added or removed by hand, it is no longer a sweep
  const cartIsSweep =
    cart.length <= sweepCandidates.length &&
    cart.every((entry, index) => entry.identifier === sweepCandidates[index].identifier);
  const sweepCount = cartIsSweep ? cart.length : 0;

  const sweep = (count: number) => setCart(sweepCandidates.slice(0, Math.min(count, SWEEP_LIMIT)));

  const toggleCart = (entry: CartEntry) => {
    if (cartIds.has(entry.identifier)) {
      setCart(cart.filter((other) => other.identifier !== entry.identifier));
    } else {
      setCart([...cart, entry]);
      setLastAdded({ key: Date.now(), price: entry.price });
    }
  };

  const itemPath = (identifier: string) => `/collections/${encodeURIComponent(slug)}/${encodeURIComponent(identifier)}`;

  // "Buy now" on a card opens the item's page: paying is confirmed there, next to the details
  const buyNow = (identifier: string) => navigate(itemPath(identifier));

  // Pressing Buy asks first: a dialog shows the items, the total and the balance
  const buyEntries = (entries: CartEntry[]) => {
    if (!user) {
      localStorage.setItem("redirectAfterLogin", window.location.pathname);
      navigate("/login");
      return;
    }
    if (entries.length > 0) setPendingPurchase(entries);
  };

  const confirmPurchase = async () => {
    if (!pendingPurchase) return;
    setPurchasing(true);
    await purchaseEntries(pendingPurchase);
    setPurchasing(false);
    setPendingPurchase(null);
  };

  // Buys the given entries one by one with the site balance and stops at the first refusal
  const purchaseEntries = async (entries: CartEntry[]) => {
    if (!contractAddress) return;

    const bought = new Set<string>();
    let refusal: string | undefined;
    for (const entry of entries) {
      if (entry.price.symbol !== "ETH") {
        refusal = `${entry.name} is priced in ${entry.price.symbol}, and the site balance is in ETH.`;
        break;
      }
      const holding = holdings.data?.get(entry.identifier);
      const result = holding
        ? await buyListedItem(holding.nftId)
        : await buyOpenSeaItem(
            {
              collectionSlug: slug,
              collectionName: collection.name,
              contractAddress,
              tokenId: entry.identifier,
              // The cart shows "#5026"; the profile should say whose #5026 it is
              name: entry.name.startsWith("#") ? `${collection.name} ${entry.name}` : entry.name,
              imageUrl: entry.imageUrl,
            },
            entry.price.value,
          );
      if (!result.success) {
        refusal = result.message;
        break;
      }
      bought.add(entry.identifier);
    }

    refreshTrading();
    if (bought.size > 0) {
      setCart((current) => current.filter((entry) => !bought.has(entry.identifier)));
      toast({
        title: bought.size === 1 ? "Item bought" : `${bought.size} items bought`,
        description: "You can find them in your profile, under NFTs.",
        variant: "success",
      });
    }
    if (refusal) {
      toast({ title: bought.size > 0 ? "The rest was not bought" : "Not bought", description: refusal, variant: "destructive" });
    }
  };

  const isSearching = trimmedQuery !== "";
  const waitingForLookup = queryIsTokenId && (lookupId !== trimmedQuery || lookup.isPending);

  const symbol = listingCurrency?.symbol ?? "";
  const hasPriceRange = filters.priceMin !== undefined || filters.priceMax !== undefined;
  const priceRangeLabel =
    filters.priceMin !== undefined && filters.priceMax !== undefined
      ? `${filters.priceMin} – ${filters.priceMax} ${symbol}`
      : filters.priceMin !== undefined
        ? `From ${filters.priceMin} ${symbol}`
        : `Up to ${filters.priceMax} ${symbol}`;
  const showsAllItems = !filters.listedOnly && !impliesListedOnly(sort, filters);
  const traitEntries = Object.entries(filters.traits);
  const activeFilterCount = traitEntries.length + (hasPriceRange ? 1 : 0) + (showsAllItems ? 1 : 0);

  const removeTrait = (type: string) => {
    const next = { ...filters.traits };
    delete next[type];
    setFilters({ ...filters, traits: next });
  };

  return (
    <div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="collection-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
              filtersOpen || activeFilterCount > 0
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border bg-card text-foreground hover:border-primary/40",
            )}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filters
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-primary/20 px-1.5 text-xs tabular-nums">
                {activeFilterCount}
                <span className="sr-only"> active</span>
              </span>
            )}
          </button>

          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="numeric"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              disabled={!contractAddress}
              placeholder={contractAddress ? "Find an item by token ID" : "Search is not available here"}
              aria-label="Find an item by token ID"
              className="h-10 w-full rounded-full border border-border bg-card pl-11 pr-11 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-primary/60 focus-visible:outline-none disabled:opacity-60 sm:text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <Select value={sort} onValueChange={(value) => setSort(value as ItemSort)}>
            <SelectTrigger
              aria-label="Sort items"
              className="h-10 w-[200px] rounded-full border-border bg-card px-4 text-sm text-foreground"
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

          <div role="group" aria-label="Card size" className="flex gap-1 rounded-full border border-border bg-card p-1">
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

      {activeFilterCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {showsAllItems && (
            <FilterChip label="All items" onRemove={() => setFilters({ ...filters, listedOnly: true })} />
          )}
          {hasPriceRange && (
            <FilterChip
              label={priceRangeLabel.trim()}
              onRemove={() => setFilters({ ...filters, priceMin: undefined, priceMax: undefined })}
            />
          )}
          {traitEntries.map(([type, value]) => (
            <FilterChip key={type} label={`${type}: ${value}`} onRemove={() => removeTrait(type)} />
          ))}
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_FILTERS)}
            className="h-8 px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            Clear all
          </button>
        </div>
      )}

      <div className={cn("mt-5", filtersOpen && "lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-5")}>
        {filtersOpen && (
          <div id="collection-filters" className="mb-5 lg:sticky lg:top-28 lg:mb-0 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto">
            <CollectionFilters
              slug={slug}
              sort={sort}
              filters={filters}
              onChange={setFilters}
              currencySymbol={listingCurrency?.symbol}
            />
          </div>
        )}

        <div className="min-w-0">
          {isSearching ? (
            !queryIsTokenId ? (
              <Notice>Token IDs are numbers. Type one, for example 1234.</Notice>
            ) : waitingForLookup ? (
              <SkeletonGrid className={GRID[density]} count={1} />
            ) : lookup.isError ? (
              <Notice action={{ label: "Try again", run: () => lookup.refetch() }}>
                We couldn't look this item up.
              </Notice>
            ) : lookup.data ? (
              <div className={cn("grid gap-3", GRID[density])}>
                <ItemCard
                  item={lookup.data.item}
                  slug={slug}
                  contractAddress={contractAddress}
                  knownPrice={lookupPrice}
                  owned={lookupHolding?.isMine === true}
                  listingCurrency={listingCurrency}
                  inCart={cartIds.has(lookup.data.item.identifier)}
                  onToggleCart={toggleCart}
                  onBuyNow={() => buyNow(lookup.data.item.identifier)}
                />
              </div>
            ) : (
              <Notice>This collection has no item #{trimmedQuery}.</Notice>
            )
          ) : list.isPending ? (
            <SkeletonGrid className={GRID[density]} count={SKELETON_CARDS} />
          ) : list.isError && items.length === 0 ? (
            <Notice action={{ label: "Try again", run: () => list.refetch() }}>
              We couldn't load this collection's items.
            </Notice>
          ) : items.length === 0 ? (
            activeFilterCount > 0 ? (
              <Notice action={{ label: "Clear filters", run: () => setFilters(DEFAULT_FILTERS) }}>
                No items match these filters.
              </Notice>
            ) : (
              <Notice>Nothing from this collection is listed for sale right now.</Notice>
            )
          ) : (
            <>
              <div
                className={cn(
                  "grid gap-3 transition-opacity duration-200",
                  GRID[density],
                  list.isPlaceholderData && "opacity-50",
                )}
                aria-busy={list.isPlaceholderData}
              >
                {items.map((item) => (
                  <ItemCard
                    key={item.identifier}
                    item={item}
                    slug={slug}
                    contractAddress={contractAddress}
                    knownPrice={prices[item.identifier]}
                    owned={holdings.data?.get(item.identifier)?.isMine === true}
                    listingCurrency={listingCurrency}
                    inCart={cartIds.has(item.identifier)}
                    onToggleCart={toggleCart}
                    onBuyNow={() => buyNow(item.identifier)}
                  />
                ))}
              </div>

              {list.hasNextPage && !list.isPlaceholderData && (
                <div className="mt-6 flex justify-center">
                  <Button
                    variant="outline"
                    className="rounded-full border-border px-6"
                    disabled={list.isFetchingNextPage}
                    onClick={() => list.fetchNextPage()}
                  >
                    {list.isFetchingNextPage
                      ? "Loading..."
                      : list.isFetchNextPageError
                        ? "Couldn't load more — try again"
                        : "Load more"}
                  </Button>
                </div>
              )}
            </>
          )}

          {/* Stays in place while searching or filtering, as long as there is something to buy or a cart to show */}
          {(cart.length > 0 || (!isSearching && items.length > 0)) && (
            <CollectionBuyBar
              candidates={isSearching ? [] : sweepCandidates}
              cart={cart}
              sweepCount={sweepCount}
              onSweep={sweep}
              onRemove={(identifier) => setCart(cart.filter((entry) => entry.identifier !== identifier))}
              onClear={() => setCart([])}
              onBuy={buyEntries}
              lastAdded={lastAdded}
              listingCurrency={listingCurrency}
            />
          )}

          <PurchaseDialog
            open={pendingPurchase !== null}
            onOpenChange={(open) => !open && setPendingPurchase(null)}
            lines={pendingPurchase ?? []}
            collectionName={collection.name}
            listingCurrency={listingCurrency}
            busy={purchasing}
            onConfirm={confirmPurchase}
          />
        </div>
      </div>
    </div>
  );
};

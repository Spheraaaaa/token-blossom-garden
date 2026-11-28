import { useMemo } from "react";
import { keepPreviousData, queryOptions, useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { FEATURED_COLLECTION_SLUG } from "@/config/featuredCollections";
import {
  fetchCollectionDetail,
  fetchCollectionItems,
  fetchCollectionPreviewItems,
  fetchCollectionSales,
  fetchCollectionStats,
  fetchCollectionTraits,
  fetchFloorHistory,
  fetchItemById,
  fetchItemDetail,
  fetchItemEvents,
  fetchItemLastSale,
  fetchItemListing,
  fetchItemPrice,
  fetchItemRarity,
  fetchOfferLevels,
  fetchTopCollections,
  OpenSeaApiError,
  type CollectionPeriod,
  type CollectionSort,
  type CollectionStats,
  type CollectionSummary,
  type FloorHistory,
  type ItemFilters,
  type ItemsCursor,
  type ItemSort,
} from "@/lib/opensea";

// Each row costs two more requests, and the key has a per-minute allowance
export const COLLECTIONS_PAGE_SIZE = 20;

// Same lifetime as the nginx cache: fresh enough for a ranking, and each refresh
// spends the API allowance
const STALE_TIME = 5 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

// A missing key or an unknown collection fails the same way every time, and the client
// has already waited out and retried rate limits itself
export const shouldRetry = (failureCount: number, error: unknown) => {
  if (error instanceof OpenSeaApiError) {
    if (error.isConfigurationError || [400, 404, 429].includes(error.status)) return false;
  }
  return failureCount < 2;
};

interface TopCollectionsOptions {
  period: CollectionPeriod;
  sort: CollectionSort;
}

export const useTopCollections = ({ period, sort }: TopCollectionsOptions) =>
  useInfiniteQuery({
    queryKey: ["opensea", "top", sort, period],
    queryFn: ({ pageParam, signal }) =>
      fetchTopCollections({ period, sort, limit: COLLECTIONS_PAGE_SIZE, cursor: pageParam, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.next,
    staleTime: STALE_TIME,
    // Keep the current rows on screen while another period or sort order loads
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

// Written once, so a row that asks for one collection and a list that asks for many
// read and fill the same cache entries
const collectionStatsQuery = (slug: string) =>
  queryOptions({
    queryKey: ["opensea", "stats", slug],
    queryFn: ({ signal }) => fetchCollectionStats(slug, signal),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

const floorHistoryQuery = (slug: string, period: CollectionPeriod) =>
  queryOptions({
    queryKey: ["opensea", "floor-history", slug, period],
    queryFn: ({ signal }) => fetchFloorHistory(slug, period, signal),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

/** Floor, owners, and the volume and sales of every period: one request serves all periods */
export const useCollectionStats = (slug: string) => useQuery(collectionStatsQuery(slug));

export const useFloorHistory = (slug: string, period: CollectionPeriod) =>
  useQuery(floorHistoryQuery(slug, period));

// --- Home page -------------------------------------------------------------------------

export interface MarketPulseRow {
  collection: CollectionSummary;
  /** Absent until the collection's own numbers have loaded */
  stats?: CollectionStats;
  history?: FloorHistory;
}

/**
 * The day's top collections by volume with each one's numbers, as one list: the home
 * page compares them with each other, which a component per collection cannot do.
 */
export const useMarketPulse = (size: number) => {
  const top = useTopCollections({ period: "one_day", sort: "volume" });
  const collections = useMemo(() => (top.data?.pages[0]?.collections ?? []).slice(0, size), [top.data, size]);

  const stats = useQueries({ queries: collections.map((collection) => collectionStatsQuery(collection.slug)) });
  const histories = useQueries({
    queries: collections.map((collection) => floorHistoryQuery(collection.slug, "one_day")),
  });

  const rows: MarketPulseRow[] = collections.map((collection, index) => ({
    collection,
    stats: stats[index]?.data,
    history: histories[index]?.data,
  }));

  return {
    rows,
    isPending: top.isPending,
    /** Every collection has answered, one way or the other: the list can now be ranked */
    isSettled: !top.isPending && [...stats, ...histories].every((query) => !query.isPending),
  };
};

// --- Collection page -------------------------------------------------------------------

export const useCollectionDetail = (slug: string) =>
  useQuery({
    queryKey: ["opensea", "collection", slug],
    queryFn: ({ signal }) => fetchCollectionDetail(slug, signal),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

/**
 * Dollar price of ETH, as OpenSea quotes it for listings. No request of the API returns
 * it by itself: it comes with any collection, and the featured one is asked for anyway.
 */
export const useEthUsdPrice = () => {
  const detail = useCollectionDetail(FEATURED_COLLECTION_SLUG);
  const currency = detail.data?.listingCurrency;

  return {
    price: currency?.symbol === "ETH" ? currency.usdPrice : undefined,
    isPending: detail.isPending,
  };
};

// --- Showcase --------------------------------------------------------------------------

/**
 * The showcase above the Collections table: one collection picked by hand, then the day's
 * top collections by volume. The ranking is the table's own first request, so the two
 * share one answer.
 */
export const useCollectionShowcase = (featuredSlug: string, size: number) => {
  const featured = useCollectionDetail(featuredSlug);
  const top = useTopCollections({ period: "one_day", sort: "volume" });

  // Both answers are waited for. Shown as they arrive, the ranked collections would come
  // first and then be pushed aside by the featured one, under the visitor's eyes.
  const isPending = featured.isPending || top.isPending;

  const collections = useMemo(() => {
    if (isPending) return [];
    const ranked = (top.data?.pages[0]?.collections ?? []).filter(
      // A card is filled with the collection's picture
      (collection) => collection.slug !== featuredSlug && collection.coverUrl,
    );
    const first: CollectionSummary[] = featured.data ? [featured.data] : [];
    return [...first, ...ranked].slice(0, size);
  }, [isPending, featured.data, top.data, featuredSlug, size]);

  return { collections, isPending };
};

export const useCollectionItems = (slug: string, sort: ItemSort, filters: ItemFilters) =>
  useInfiniteQuery({
    queryKey: ["opensea", "items", slug, sort, filters],
    queryFn: ({ pageParam, signal }) => fetchCollectionItems(slug, sort, filters, pageParam, signal),
    initialPageParam: undefined as ItemsCursor | undefined,
    getNextPageParam: (lastPage) => lastPage.next,
    staleTime: STALE_TIME,
    // Keep the current cards on screen while another order or filter loads
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

export const useCollectionPreviewItems = (slug: string) =>
  useQuery({
    queryKey: ["opensea", "preview-items", slug],
    queryFn: ({ signal }) => fetchCollectionPreviewItems(slug, signal),
    // Which few items illustrate a collection does not need to be fresh
    staleTime: HOUR,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

export const useCollectionTraits = (slug: string, enabled: boolean) =>
  useQuery({
    queryKey: ["opensea", "traits", slug],
    queryFn: ({ signal }) => fetchCollectionTraits(slug, signal),
    enabled,
    // Trait lists change only when a collection is revealed or re-indexed
    staleTime: HOUR,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

// Per-card lookups. Each is a request of its own, so a card asks only once it is on screen.

export const useItemPrice = (slug: string, identifier: string, enabled: boolean) =>
  useQuery({
    queryKey: ["opensea", "item-price", slug, identifier],
    queryFn: ({ signal }) => fetchItemPrice(slug, identifier, signal),
    enabled,
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

export const useItemRarity = (contractAddress: string | undefined, identifier: string, enabled: boolean) =>
  useQuery({
    queryKey: ["opensea", "item-rarity", contractAddress, identifier],
    queryFn: ({ signal }) => fetchItemRarity(contractAddress!, identifier, signal),
    enabled: enabled && Boolean(contractAddress),
    // A rank moves only when the whole collection is re-ranked
    staleTime: 24 * HOUR,
    gcTime: HOUR,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

export const useItemLastSale = (contractAddress: string | undefined, identifier: string, enabled: boolean) =>
  useQuery({
    queryKey: ["opensea", "item-last-sale", contractAddress, identifier],
    queryFn: ({ signal }) => fetchItemLastSale(contractAddress!, identifier, signal),
    enabled: enabled && Boolean(contractAddress),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

/** One item looked up by token id; idle until there is an id and a contract to ask */
export const useItemById = (slug: string, contractAddress: string | undefined, identifier: string) =>
  useQuery({
    queryKey: ["opensea", "item", slug, identifier],
    queryFn: ({ signal }) => fetchItemById(slug, contractAddress!, identifier, signal),
    enabled: Boolean(contractAddress) && identifier !== "",
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

export const OFFER_LEVELS_SHOWN = 20;

/** The page header reads the top offer from the same answer the Offers tab lists */
export const useOfferLevels = (slug: string) =>
  useQuery({
    queryKey: ["opensea", "offer-levels", slug],
    queryFn: ({ signal }) => fetchOfferLevels(slug, OFFER_LEVELS_SHOWN, signal),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

// --- Item page -------------------------------------------------------------------------

/** The item itself; idle until the collection's contract is known */
export const useItemDetail = (contractAddress: string | undefined, identifier: string) =>
  useQuery({
    queryKey: ["opensea", "item-detail", contractAddress, identifier],
    queryFn: ({ signal }) => fetchItemDetail(contractAddress!, identifier, signal),
    enabled: Boolean(contractAddress) && identifier !== "",
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

export const useItemListing = (slug: string, identifier: string) =>
  useQuery({
    queryKey: ["opensea", "item-listing", slug, identifier],
    queryFn: ({ signal }) => fetchItemListing(slug, identifier, signal),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

export const useItemEvents = (contractAddress: string | undefined, identifier: string) =>
  useInfiniteQuery({
    queryKey: ["opensea", "item-events", contractAddress, identifier],
    queryFn: ({ pageParam, signal }) => fetchItemEvents(contractAddress!, identifier, pageParam, signal),
    enabled: Boolean(contractAddress),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.next,
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

export const useCollectionSales = (slug: string) =>
  useInfiniteQuery({
    queryKey: ["opensea", "sales", slug],
    queryFn: ({ pageParam, signal }) => fetchCollectionSales(slug, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.next,
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

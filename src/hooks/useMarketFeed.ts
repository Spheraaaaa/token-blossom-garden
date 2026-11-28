import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { shouldRetry } from "@/hooks/useOpenSeaCollections";
import {
  fetchCollectionFeed,
  fetchFeedCollections,
  type Amount,
  type CollectionSale,
  type CollectionSummary,
  type FeedSource,
  type FreshListing,
} from "@/lib/opensea";
import { collectionHoldingsQuery } from "@/lib/trading";

// Same lifetime as the nginx cache in front of the API
const STALE_TIME = 5 * 60 * 1000;
/** Collections read at a time: each is one request, and the key has a per-minute allowance */
export const FEED_BATCH = 8;
const SALES_ON_TAPE = 24;

/** One NFT of the feed: a listing, with the collection it came from */
export interface FeedItem extends FreshListing {
  /** Unique across collections */
  key: string;
  collectionName: string;
  collectionImageUrl?: string;
}

export interface FeedCollection extends CollectionSummary {
  /** How many of its items are in the feed; absent while its listings are on their way */
  count?: number;
  /** The cheapest of them */
  lowest?: Amount;
}

export interface FeedSale extends CollectionSale {
  slug: string;
  collectionName: string;
}

export const itemPath = (item: { slug: string; identifier: string }) =>
  `/collections/${encodeURIComponent(item.slug)}/${encodeURIComponent(item.identifier)}`;

export const collectionPath = (slug: string) => `/collections/${encodeURIComponent(slug)}`;

/** What a price is worth in dollars, when it is in ETH and the rate is known */
export const toUsd = (price: Amount, ethUsd?: number) =>
  ethUsd !== undefined && (price.symbol === "ETH" || price.symbol === "WETH") ? price.value * ethUsd : undefined;

/** The current time, renewed every minute: "5 min. ago" must not stand still */
const useNow = () => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
};

const cheapest = (items: FeedItem[]) => {
  const symbol = items[0]?.price.symbol;
  const sameCurrency = items.filter((item) => item.price.symbol === symbol);
  if (sameCurrency.length === 0) return undefined;
  return sameCurrency.reduce((lowest, item) => (item.price.value < lowest.value ? item.price : lowest), sameCurrency[0].price);
};

/**
 * Single NFTs that were just put up for sale, pulled from the first `collectionCount`
 * collections of one of OpenSea's lists.
 *
 * The API has no feed across collections that is fit to show (the global one mixes every
 * chain with spam), so each collection is asked for its own latest listings and the
 * answers are dealt into one list in turn: the newest of each collection, then the
 * second newest of each. A bot relisting one collection every minute cannot fill the page.
 */
export const useMarketFeed = (source: FeedSource, collectionCount: number = FEED_BATCH) => {
  const queryClient = useQueryClient();
  const now = useNow();

  const list = useQuery({
    queryKey: ["opensea", "feed-collections", source],
    queryFn: ({ signal }) => fetchFeedCollections(source, signal),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });

  const ranked = list.data;
  const collections = useMemo(() => (ranked ?? []).slice(0, collectionCount), [ranked, collectionCount]);

  const feeds = useQueries({
    queries: collections.map((collection) => ({
      queryKey: ["opensea", "feed", collection.slug],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchCollectionFeed(collection.slug, signal),
      staleTime: STALE_TIME,
      refetchOnWindowFocus: false,
      retry: shouldRetry,
    })),
    combine: (results) => ({
      data: results.map((result) => result.data),
      settled: results.map((result) => !result.isPending),
      isFetching: results.some((result) => result.isFetching),
      failed: results.filter((result) => result.isError).length,
      error: results.find((result) => result.error)?.error ?? null,
      updatedAt: results.reduce((latest, result) => Math.max(latest, result.dataUpdatedAt), 0),
    }),
  });

  // An item that has an owner on PureNFT is shown with PureNFT's state on its own page,
  // not with OpenSea's listing: it does not belong in a feed of OpenSea listings
  const held = useQueries({
    queries: collections.map((collection) => collectionHoldingsQuery(collection.slug)),
    combine: (results) => results.map((result) => result.data),
  });

  const feed = useMemo(() => {
    const perCollection: FeedItem[][] = [];
    const feedCollections: FeedCollection[] = [];
    const sales: FeedSale[] = [];

    collections.forEach((collection, index) => {
      const answer = feeds.data[index];
      if (!answer) {
        // Still loading, or failed: a failed collection simply has nothing in the feed
        feedCollections.push(feeds.settled[index] ? { ...collection, count: 0 } : collection);
        return;
      }

      const owned = held[index];
      const live = answer.listings
        .filter((listing) => (listing.expiresAt === undefined || listing.expiresAt > now) && !owned?.has(listing.identifier))
        .map<FeedItem>((listing) => ({
          ...listing,
          key: `${listing.slug}:${listing.identifier}`,
          collectionName: collection.name,
          collectionImageUrl: collection.imageUrl,
        }));

      perCollection.push(live);
      feedCollections.push({ ...collection, count: live.length, lowest: cheapest(live) });
      for (const sale of answer.sales) sales.push({ ...sale, slug: collection.slug, collectionName: collection.name });
    });

    const items: FeedItem[] = [];
    const longest = Math.max(0, ...perCollection.map((listings) => listings.length));
    for (let rank = 0; rank < longest; rank += 1) {
      for (const listings of perCollection) {
        if (listings[rank]) items.push(listings[rank]);
      }
    }

    return {
      items,
      /** The newest listing of each collection */
      lots: perCollection.flatMap((listings) => listings.slice(0, 1)),
      collections: feedCollections,
      sales: sales.sort((a, b) => b.timestamp - a.timestamp).slice(0, SALES_ON_TAPE),
    };
  }, [collections, feeds.data, feeds.settled, held, now]);

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["opensea", "feed-collections"] });
    void queryClient.invalidateQueries({ queryKey: ["opensea", "feed"] });
  }, [queryClient]);

  // The first collections are waited for together. Shown as they arrive, the piece on
  // the stage would be replaced under the visitor's eyes; later batches just join the wall.
  const isPending = list.isPending || feeds.settled.slice(0, FEED_BATCH).some((settled) => !settled);
  const isError = list.isError || (collections.length > 0 && feeds.failed === collections.length);

  return {
    ...feed,
    isPending,
    isError,
    error: list.error ?? feeds.error,
    /** Collections past the first batch are still answering */
    isLoadingMore: !isPending && feeds.settled.some((settled) => !settled),
    isRefreshing: !isPending && (list.isFetching || feeds.isFetching),
    hasMoreCollections: (ranked?.length ?? 0) > collectionCount,
    updatedAt: feeds.updatedAt,
    refresh,
  };
};

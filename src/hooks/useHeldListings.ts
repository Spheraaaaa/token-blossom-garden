import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import {
  fetchCollectionItems,
  fetchItemById,
  isPriceSort,
  type CollectionItem,
  type ItemFilters,
  type ItemSort,
} from "@/lib/opensea";
import type { Holding } from "@/lib/trading";

const STALE_TIME = 60 * 1000;

interface HeldListingsInput {
  slug: string;
  contractAddress?: string;
  sort: ItemSort;
  filters: ItemFilters;
  /** OpenSea's items in OpenSea's order, without the ones PureNFT has its own price for */
  base: CollectionItem[];
  /** Every item OpenSea's list brought: the name and the picture are taken from here */
  known: CollectionItem[];
  holdings?: Map<string, Holding>;
  /** OpenSea has more pages after the loaded ones */
  hasMore: boolean;
  /** The list on screen is the one asked for, not the previous one shown while it loads */
  ready: boolean;
}

/**
 * Puts the items listed on PureNFT into a price-sorted list of OpenSea's items.
 *
 * OpenSea orders the list by its own prices and knows nothing of PureNFT's: an item sold
 * here for 1 ETH would sit where OpenSea's 0.128 ETH listing puts it, or be missing when
 * OpenSea has no listing for it. So such items are taken out of the list and put back
 * where their PureNFT price belongs among the items loaded so far. An item that belongs
 * further than the loaded pages reach appears when those pages are loaded.
 *
 * The place is found with one request per item: OpenSea is asked for its cheapest items
 * priced at or above the PureNFT price. Cheapest first, the item goes right before those
 * neighbours; dearest first, right after them.
 */
export const useHeldListings = ({
  slug,
  contractAddress,
  sort,
  filters,
  base,
  known,
  holdings,
  hasMore,
  ready,
}: HeldListingsInput): CollectionItem[] => {
  const ascending = sort === "price_asc";
  const priceSorted = isPriceSort(sort);

  const knownById = useMemo(() => new Map(known.map((item) => [item.identifier, item])), [known]);

  const candidates = useMemo(() => {
    if (!priceSorted || !holdings) return [];
    // Which traits an item has is OpenSea's knowledge: with a trait filter on, only the
    // items its answer contains are known to match
    const traitFiltered = Object.keys(filters.traits).length > 0;
    return [...holdings.values()].filter(
      (holding) =>
        holding.forSale &&
        (filters.priceMin === undefined || holding.price >= filters.priceMin) &&
        (filters.priceMax === undefined || holding.price <= filters.priceMax) &&
        (!traitFiltered || knownById.has(holding.tokenId)),
    );
  }, [priceSorted, holdings, filters, knownById]);

  // The name and the picture of the ones OpenSea's list did not bring
  const missing = useMemo(
    () => candidates.filter((holding) => !knownById.has(holding.tokenId)).map((holding) => holding.tokenId),
    [candidates, knownById],
  );
  const fetched = useQueries({
    queries: missing.map((tokenId) => ({
      queryKey: ["opensea", "item", slug, tokenId],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchItemById(slug, contractAddress!, tokenId, signal),
      enabled: Boolean(contractAddress),
      staleTime: STALE_TIME,
      refetchOnWindowFocus: false,
      retry: false,
    })),
    combine: (results) => results.map((result) => result.data?.item),
  });

  // For each candidate, OpenSea's cheapest items at or above its price, cheapest first:
  // undefined while the answer is on its way. Items PureNFT holds are passed over: they
  // are not in the list at the place OpenSea gives them.
  const neighbours = useQueries({
    queries: candidates.map((holding) => ({
      queryKey: ["trading", "neighbour", slug, filters, holding.tokenId, holding.price],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const page = await fetchCollectionItems(
          slug,
          "price_asc",
          { ...filters, listedOnly: true, priceMin: holding.price },
          undefined,
          signal,
        );
        return page.items.filter((item) => !holdings?.has(item.identifier)).map((item) => item.identifier);
      },
      staleTime: STALE_TIME,
      refetchOnWindowFocus: false,
      retry: false,
    })),
    combine: (results) => results.map((result) => result.data),
  });

  return useMemo(() => {
    if (!ready || candidates.length === 0) return base;

    const indexById = new Map(base.map((item, index) => [item.identifier, index]));
    const inserts: { item: CollectionItem; index: number; price: number }[] = [];

    candidates.forEach((holding, order) => {
      const item = knownById.get(holding.tokenId) ?? fetched[missing.indexOf(holding.tokenId)];
      const dearer = neighbours[order];
      if (!item || dearer === undefined) return;

      let index: number | undefined;
      if (dearer.length === 0) {
        // Nothing on OpenSea costs as much: last when cheapest first, first otherwise
        index = ascending ? undefined : 0;
      } else {
        // Items of the same price come in any order, so the place is taken from all of the
        // neighbours that are on screen: before the first of them, or after the last
        const places = dearer.flatMap((identifier) => indexById.get(identifier) ?? []);
        if (places.length > 0 && ascending) index = Math.min(...places);
        if (places.length > 0 && !ascending) {
          const last = Math.max(...places);
          // The last loaded item costs as much or more: the next page may bring others that do
          index = last === base.length - 1 && hasMore ? undefined : last + 1;
        }
      }
      if (index === undefined) {
        // Its place is past everything loaded: on a page that is not here yet, or the end
        if (hasMore) return;
        index = base.length;
      }
      inserts.push({ item, index, price: holding.price });
    });
    if (inserts.length === 0) return base;

    inserts.sort((a, b) => a.index - b.index || (ascending ? a.price - b.price : b.price - a.price));
    const merged = [...base];
    for (let position = inserts.length - 1; position >= 0; position -= 1) {
      merged.splice(inserts[position].index, 0, inserts[position].item);
    }
    return merged;
  }, [ready, base, candidates, knownById, fetched, missing, neighbours, hasMore, ascending]);
};

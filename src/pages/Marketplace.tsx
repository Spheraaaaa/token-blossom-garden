
import { useEffect, useMemo, useState, Suspense, lazy } from "react";
import { useInView } from "react-intersection-observer";
import { supabase } from "@/lib/supabase";
import { buildVisitOrder, recordShown } from "@/lib/marketplaceOrder";
import { useInfiniteQuery } from "@tanstack/react-query";
import { MarketplaceStats } from "@/components/marketplace/MarketplaceStats";
import { MarketplaceSearch } from "@/components/marketplace/MarketplaceSearch";
import { useIsMobile } from "@/hooks/use-mobile";

// Conditional imports based on device type
const NFTGrid = lazy(() => import("@/components/marketplace/NFTGrid").then(module => ({ default: module.NFTGrid })));
const SimpleMobileNFTGrid = lazy(() => import("@/components/marketplace/SimpleMobileNFTGrid").then(module => ({ default: module.SimpleMobileNFTGrid })));

interface NFT {
  id: string;
  name: string;
  image: string;
  price: string;
  creator: string;
  created_at: string;
  owner_id: string | null;
}

const ITEMS_PER_PAGE = 4; // Reduced items per page for better mobile experience
const ID_BATCH_SIZE = 1000;
const SEARCH_DEBOUNCE_MS = 300;

// Show NFTs without owner OR with for_sale=true
const MARKETPLACE_FILTER = 'owner_id.is.null,for_sale.eq.true';

// The full display order is fixed once per query and carried through the page
// params, so every lazy-loaded page is a disjoint slice of the same list.
interface PageCursor {
  orderedIds: string[] | null;
  index: number;
}

const INITIAL_CURSOR: PageCursor = { orderedIds: null, index: 0 };

// Double-quoted so commas, dots and parentheses in the search can't break the filter syntax
const toIlikePattern = (term: string) => `"%${term.replace(/[\\"]/g, '\\$&')}%"`;

// IDs of every NFT matching the search, in the order of the chosen sort
const fetchMatchingIds = async (search: string, sortBy: string): Promise<string[]> => {
  const ids: string[] = [];
  let total = Infinity;

  while (ids.length < total) {
    let query = supabase
      .from('nfts')
      .select('id', { count: 'exact' })
      .or(MARKETPLACE_FILTER);

    if (search) {
      const pattern = toIlikePattern(search);
      query = query.or(`name.ilike.${pattern},creator.ilike.${pattern}`);
    }

    switch (sortBy) {
      case "newest":
        query = query.order('created_at', { ascending: false });
        break;
      case "oldest":
        query = query.order('created_at', { ascending: true });
        break;
      case "price-asc":
        query = query.order('price', { ascending: true });
        break;
      case "price-desc":
        query = query.order('price', { ascending: false });
        break;
    }

    // id as the last sort key keeps the order deterministic, so batches never overlap
    const { data, error, count } = await query
      .order('id', { ascending: true })
      .range(ids.length, ids.length + ID_BATCH_SIZE - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;

    ids.push(...data.map((row) => row.id as string));
    if (count !== null) total = count;
  }

  return [...new Set(ids)];
};

const STATEMENT_TIMEOUT = '57014';

// NFT images are stored inline, so a single row can weigh several megabytes. Each NFT is
// loaded in its own request: statements stay small, and a row too heavy to load in time
// is skipped instead of failing the whole page. Results keep the order of `ids`.
const fetchNFTsByIds = async (ids: string[]): Promise<NFT[]> => {
  const results = await Promise.all(
    ids.map((id) =>
      supabase
        .from('nfts')
        .select('*')
        .eq('id', id)
        .or(MARKETPLACE_FILTER)
    )
  );

  const nfts: NFT[] = [];
  for (const { data, error } of results) {
    if (error) {
      if (error.code === STATEMENT_TIMEOUT) continue;
      throw error;
    }
    // Empty when the NFT was sold after the order was built
    if (data?.[0]) nfts.push(data[0]);
  }
  return nfts;
};

const Marketplace = () => {
  const isMobile = useIsMobile();

  useEffect(() => {
    document.title = "PureNFT - Marketplace";
    return () => {
      document.title = "PureNFT";
    };
  }, []);

  const { ref, inView } = useInView();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState("random");
  // Unique per mount: every visit to the page gets its own query and its own shuffle
  const [visitId] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchNFTs = async ({ pageParam }: { pageParam: PageCursor }) => {
    let orderedIds = pageParam.orderedIds;
    if (!orderedIds) {
      const ids = await fetchMatchingIds(debouncedSearch, sortBy);
      orderedIds = sortBy === "random" ? buildVisitOrder(ids) : ids;
    }

    let index = pageParam.index;
    let items: NFT[] = [];

    // A slice can come back empty (NFTs sold meanwhile, or skipped as too heavy);
    // keep going until the page has something to show or the list ends.
    while (items.length === 0 && index < orderedIds.length) {
      const pageIds = orderedIds.slice(index, index + ITEMS_PER_PAGE);
      index += pageIds.length;
      items = await fetchNFTsByIds(pageIds);
    }

    recordShown(visitId, items.map((nft) => nft.id));

    const nextCursor: PageCursor | undefined =
      index < orderedIds.length ? { orderedIds, index } : undefined;

    return { items, nextCursor };
  };

  const {
    data,
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['nfts', 'marketplace', visitId, debouncedSearch, sortBy],
    queryFn: fetchNFTs,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    initialPageParam: INITIAL_CURSOR,
    // The order must not change while the list is on screen, and must not be reused by the next visit
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    // Pages share one large orderedIds array; deep-comparing it on every fetch is wasted work
    structuralSharing: false,
  });

  useEffect(() => {
    if (inView && !isLoading && !isFetchingNextPage && hasNextPage) {
      fetchNextPage();
    }
  }, [inView, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage]);

  const allNFTs = useMemo(() => {
    const seen = new Set<string>();
    const unique: NFT[] = [];
    for (const page of data?.pages ?? []) {
      for (const nft of page.items) {
        if (seen.has(nft.id)) continue;
        seen.add(nft.id);
        unique.push(nft);
      }
    }
    return unique;
  }, [data]);

  if (error) {
    return (
      <div className="container mx-auto px-4 pt-24">
        <div className="text-center text-red-500">
          Error loading NFTs. Please try again later.
        </div>
      </div>
    );
  }

  // Mobile version - simple and fast
  if (isMobile) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 pt-4">
          <div className="mb-6 pt-4">
            <h1 className="font-display text-3xl font-bold text-foreground">NFT Marketplace</h1>
            <p className="mt-2 text-muted-foreground">Discover amazing digital art</p>
          </div>

          <div className="mb-6">
            <MarketplaceSearch
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              sortBy={sortBy}
              setSortBy={setSortBy}
            />
          </div>
          
          <Suspense fallback={
            <div className="flex items-center justify-center p-8">
              <div className="animate-spin rounded-full h-6 w-6 border-2 border-primary border-t-transparent"></div>
              <span className="ml-2 text-sm">Loading...</span>
            </div>
          }>
            <SimpleMobileNFTGrid
              nfts={allNFTs}
              isLoading={isLoading}
              isFetchingNextPage={isFetchingNextPage}
              lastElementRef={ref}
            />
          </Suspense>
        </div>
      </div>
    );
  }

  // Desktop version - full features
  return (
    <div className="relative min-h-screen bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{ background: "radial-gradient(55% 100% at 50% 0%, hsl(263 84% 74% / 0.12), transparent 70%)" }}
      />

      <div className="container relative mx-auto px-4 sm:px-6 pt-12 pb-16 md:pt-16">
        <div className="max-w-3xl">
          <h1 className="font-display text-4xl md:text-6xl font-bold text-foreground">
            NFT Marketplace
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Discover extraordinary digital art and collectibles from visionary creators worldwide.{" "}
            <span className="text-foreground">Join the future of digital ownership</span>
          </p>
        </div>

        <div className="mt-10">
          <MarketplaceStats />
        </div>

        <div className="mt-10">
          <MarketplaceSearch
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            sortBy={sortBy}
            setSortBy={setSortBy}
          />
        </div>

        <Suspense
          fallback={
            <div className="flex items-center justify-center gap-3 p-12 text-muted-foreground">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
              Loading NFTs...
            </div>
          }
        >
          <div className="mt-4 min-h-[300px]">
            <NFTGrid
              nfts={allNFTs}
              isLoading={isLoading}
              isFetchingNextPage={isFetchingNextPage}
              lastElementRef={ref}
            />
          </div>
        </Suspense>
      </div>
    </div>
  );
};

export default Marketplace;

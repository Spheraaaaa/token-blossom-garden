
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Panel } from "@/components/profile/Panel";
import { LayoutGrid, List } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { ownerBidsKey, useOwnerBids } from "@/hooks/useOwnerBids";
import { OwnedNFTCard } from "@/components/nft/OwnedNFTCard";
import { EmptyNFTState } from "@/components/EmptyNFTState";
import { notifications } from "@/utils/notifications";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import type { NFT } from "@/types/nft";
import { Skeleton } from "@/components/ui/skeleton";
import { formatEth } from "@/lib/bids";
import { cn } from "@/lib/utils";

interface UserNFTCollectionProps {
  /** Opens the Bids tab on the bids of one NFT. */
  onShowBids?: (nftId: string) => void;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

type Filter = "all" | "listed" | "unlisted";

// Two cards across on a phone, then as many as fit
const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))]";

export const UserNFTCollection = ({ onShowBids }: UserNFTCollectionProps = {}) => {
  const [nfts, setNfts] = useState<NFT[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filter, setFilter] = useState<Filter>("all");
  const { user } = useSecureAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const { data: ownerBids } = useOwnerBids(userId);
  const bids = ownerBids?.bids;

  const loadCollection = useCallback(async () => {
    if (!userId) return;

    try {
      const { data, error } = await supabase
        .from('nfts')
        .select('*')
        .eq('owner_id', userId);

      if (error) throw error;

      setNfts((data || []) as NFT[]);
    } catch (error) {
      console.error("Error fetching user NFTs:", error);
      notifications.error.nftsLoadFailed(error);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadCollection();
  }, [loadCollection]);

  const handleCancelSale = async (id: string) => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from('nfts')
        .update({
          for_sale: false,
          marketplace: null
        })
        .eq('id', id)
        .eq('owner_id', userId);

      if (error) throw error;

      setNfts(prevNfts =>
        prevNfts.map(nft =>
          nft.id === id
            ? { ...nft, for_sale: false, marketplace: null }
            : nft
        )
      );
      // Taking an NFT off sale removes every bid on it
      queryClient.invalidateQueries({ queryKey: ownerBidsKey(userId) });
      // The collection pages show this item's state too
      queryClient.invalidateQueries({ queryKey: ["trading"] });

      toast({ title: "Sale cancelled", description: "The NFT is no longer for sale." });
    } catch (error) {
      console.error("Error cancelling sale:", error);
      notifications.error.saleCancelFailed(error);
    }
  };

  const handleUpdatePrice = async (id: string, price: string) => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from('nfts')
        .update({ price })
        .eq('id', id)
        .eq('owner_id', userId);

      if (error) throw error;

      setNfts(prevNfts =>
        prevNfts.map(nft =>
          nft.id === id ? { ...nft, price } : nft
        )
      );
      // The Bids tab compares each bid with the price
      queryClient.invalidateQueries({ queryKey: ownerBidsKey(userId) });
      queryClient.invalidateQueries({ queryKey: ["trading"] });

      toast({ title: "Price updated", description: `The NFT is now listed for ${price} ETH.` });
    } catch (error) {
      console.error("Error updating price:", error);
      notifications.error.priceUpdateFailed(error);
    }
  };

  // How many bids each NFT has and the highest of them
  const bidStats = useMemo(() => {
    const stats = new Map<string, { count: number; top: number }>();
    for (const bid of bids ?? []) {
      const current = stats.get(bid.nft_id);
      const amount = Number(bid.bid_amount);
      stats.set(bid.nft_id, {
        count: (current?.count ?? 0) + 1,
        top: Math.max(current?.top ?? 0, amount),
      });
    }
    return stats;
  }, [bids]);

  const listedNFTs = nfts.filter(nft => nft.for_sale);
  const unlistedNFTs = nfts.filter(nft => !nft.for_sale);
  const totalBids = bids?.length ?? 0;
  const listedValue = listedNFTs.reduce((sum, nft) => sum + (Number(nft.price) || 0), 0);

  const filterOptions: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "All", count: nfts.length },
    { value: "listed", label: "Listed", count: listedNFTs.length },
    { value: "unlisted", label: "Not listed", count: unlistedNFTs.length },
  ];
  // Listed ones first: they are the ones that need attention
  const shown = filter === "listed" ? listedNFTs : filter === "unlisted" ? unlistedNFTs : [...listedNFTs, ...unlistedNFTs];

  const gridClass = viewMode === 'grid' ? GRID : "divide-y divide-border";

  const renderCards = (items: NFT[]) =>
    items.map(nft => {
      const stats = bidStats.get(nft.id);
      // An item bought from an OpenSea collection has its page there, with its traits and history
      const fromCollection = nft.collection_slug && nft.token_id;

      return (
        <OwnedNFTCard
          key={nft.id}
          id={nft.id}
          name={nft.name}
          image={nft.image}
          price={String(nft.price)}
          creator={nft.creator}
          isForSale={nft.for_sale === true}
          viewMode={viewMode}
          detailUrl={
            fromCollection
              ? `/collections/${encodeURIComponent(nft.collection_slug!)}/${encodeURIComponent(nft.token_id!)}`
              : `/nft/${nft.id}`
          }
          collectionUrl={fromCollection ? `/collections/${encodeURIComponent(nft.collection_slug!)}` : undefined}
          bidCount={stats?.count ?? 0}
          topBid={stats ? stats.top : null}
          onCancelSale={handleCancelSale}
          onUpdatePrice={handleUpdatePrice}
          onShowBids={(nftId) => onShowBids?.(nftId)}
        />
      );
    });

  const toggleClass = (active: boolean) =>
    `h-8 w-8 rounded-md ${
      active
        ? 'bg-primary/15 text-primary hover:bg-primary/15 hover:text-primary'
        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
    }`;

  const summary = isLoading
    ? "Loading your collection"
    : nfts.length === 0
      ? "NFTs you buy appear here"
      : [
          plural(nfts.length, "NFT"),
          listedNFTs.length > 0
            ? `${listedNFTs.length} listed for ${formatEth(listedValue)} ETH in total`
            : "none listed for sale",
          totalBids > 0 ? `${plural(totalBids, "bid")} to review` : null,
        ].filter(Boolean).join(" · ");

  return (
    <Panel
      title="My NFTs"
      description={summary}
      actions={nfts.length > 0 &&
        <div className="flex items-center rounded-lg border border-border bg-background/60 p-1" role="group" aria-label="View mode">
          <Button
            variant="ghost"
            size="icon"
            className={toggleClass(viewMode === 'grid')}
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            aria-pressed={viewMode === 'grid'}
          >
            <LayoutGrid className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={toggleClass(viewMode === 'list')}
            onClick={() => setViewMode('list')}
            aria-label="List view"
            aria-pressed={viewMode === 'list'}
          >
            <List className="h-4 w-4" />
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <div className={GRID} aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border p-2">
              <Skeleton className="aspect-square w-full rounded-lg" />
              <Skeleton className="mx-1 mt-3 h-4 w-2/3" />
              <Skeleton className="mx-1 mt-3 h-5 w-20" />
              <Skeleton className="mt-4 h-9 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : nfts.length > 0 ? (
        <>
          <div role="group" aria-label="Show" className="inline-flex max-w-full rounded-full border border-border bg-background/60 p-1">
            {filterOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors",
                  filter === option.value ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
                <span className="text-xs tabular-nums opacity-70">{option.count}</span>
              </button>
            ))}
          </div>

          {shown.length > 0 ? (
            <div className={cn("mt-5", gridClass)}>{renderCards(shown)}</div>
          ) : (
            <p className="mt-5 rounded-xl border border-dashed border-border px-5 py-10 text-center text-sm text-muted-foreground">
              {filter === "listed"
                ? "None of your NFTs is for sale. Choose List for sale on one to set its price."
                : "All of your NFTs are listed for sale."}
            </p>
          )}
        </>
      ) : (
        <EmptyNFTState />
      )}
    </Panel>
  );
};

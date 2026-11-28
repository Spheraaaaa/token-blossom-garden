import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gavel } from "lucide-react";
import { Panel } from "./Panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ActiveBids from "@/components/nft/ActiveBids";
import { supabase } from "@/lib/supabase";
import { notifications } from "@/utils/notifications";
import { formatEth } from "@/lib/bids";
import { ownerBidsKey, useOwnerBids, type OwnerBid } from "@/hooks/useOwnerBids";

type SortOrder = "highest" | "lowest" | "newest";

const ALL_NFTS = "all";

const SORTERS: Record<SortOrder, (a: OwnerBid, b: OwnerBid) => number> = {
  highest: (a, b) => Number(b.bid_amount) - Number(a.bid_amount),
  lowest: (a, b) => Number(a.bid_amount) - Number(b.bid_amount),
  newest: (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

interface BidsTabProps {
  userId: string | undefined;
  /** The NFT whose bids are shown; null shows the bids on every NFT. */
  focusedNftId: string | null;
  onFocusChange: (nftId: string | null) => void;
  /** Takes the user to the NFTs tab, where NFTs are listed for sale. */
  onGoToNfts: () => void;
}

/**
 * Every bid on the user's listed NFTs, grouped by NFT so an offer is always read
 * next to the price it answers. The NFT filter and the order are the two things a
 * seller changes while deciding, so they sit in the panel header.
 */
export const BidsTab = ({ userId, focusedNftId, onFocusChange, onGoToNfts }: BidsTabProps) => {
  const queryClient = useQueryClient();
  const [sortOrder, setSortOrder] = useState<SortOrder>("highest");
  const { data, isPending } = useOwnerBids(userId);

  const listed = data?.listed;
  const bids = data?.bids;

  // One group per NFT that has bids, each with its bids in the chosen order
  const groups = useMemo(() => {
    const byNft = new Map<string, OwnerBid[]>();
    for (const bid of bids ?? []) {
      const list = byNft.get(bid.nft_id) ?? [];
      list.push(bid);
      byNft.set(bid.nft_id, list);
    }

    return (listed ?? [])
      .filter((nft) => byNft.has(nft.id))
      .map((nft) => {
        const nftBids = [...(byNft.get(nft.id) ?? [])].sort(SORTERS[sortOrder]);
        const highest = Math.max(...nftBids.map((bid) => Number(bid.bid_amount)));
        return { nft, bids: nftBids, highest };
      })
      // The NFT with the best offer comes first
      .sort((a, b) => b.highest - a.highest);
  }, [listed, bids, sortOrder]);

  const withBidsIds = groups.map((group) => group.nft.id);

  // Thumbnails only for the NFTs that have bids: images are heavy, and most NFTs have none to show here
  const { data: thumbnails } = useQuery({
    queryKey: ["nft-thumbnails", withBidsIds],
    queryFn: async (): Promise<Record<string, string>> => {
      const { data: rows, error } = await supabase.from("nfts").select("id, image").in("id", withBidsIds);
      if (error) throw error;
      return Object.fromEntries((rows ?? []).map((row) => [row.id, row.image]));
    },
    enabled: withBidsIds.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const reload = () => {
    queryClient.invalidateQueries({ queryKey: ownerBidsKey(userId) });
  };

  const handleBidDeclined = () => {
    notifications.success.bidDeclined();
    reload();
  };

  // A filter left on an NFT that has no bids any more (sold, unlisted, last bid declined) shows everything
  const focused = focusedNftId && withBidsIds.includes(focusedNftId) ? focusedNftId : null;
  const visibleGroups = focused ? groups.filter((group) => group.nft.id === focused) : groups;

  const totalBids = bids?.length ?? 0;
  const listedWithoutBids = (listed?.length ?? 0) - groups.length;

  if (isPending) {
    return (
      <Panel title="Bids" description="Loading the bids on your NFTs">
        <div className="space-y-6" aria-busy="true">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="space-y-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 rounded-lg" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-28" />
                </div>
              </div>
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </Panel>
    );
  }

  if (groups.length === 0) {
    const hasListings = (listed?.length ?? 0) > 0;

    return (
      <Panel title="Bids" description="Bids on the NFTs you have listed for sale">
        <div className="flex flex-col items-center py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <Gavel className="h-6 w-6 text-primary" aria-hidden="true" />
          </span>
          <h3 className="mt-5 text-lg font-semibold text-foreground">No bids yet</h3>
          <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {hasListings
              ? `You have ${plural(listed?.length ?? 0, "NFT")} listed for sale. Bids on ${listed?.length === 1 ? "it" : "them"} will appear here.`
              : "Bids are made on NFTs that are listed for sale. List one of yours and its bids will appear here."}
          </p>
          <Button variant="outline" onClick={onGoToNfts} className="mt-6 h-10 rounded-full px-5">
            {hasListings ? "View my NFTs" : "List an NFT for sale"}
          </Button>
        </div>
      </Panel>
    );
  }

  return (
    <Panel
      title="Bids"
      description={`${plural(totalBids, "bid")} on ${plural(groups.length, "NFT")}. Accepting a bid sells the NFT at that price and removes the other bids on it.`}
      actions={
        <>
          {groups.length > 1 && (
            <Select value={focused ?? ALL_NFTS} onValueChange={(value) => onFocusChange(value === ALL_NFTS ? null : value)}>
              <SelectTrigger className="h-10 w-full rounded-full sm:w-[200px]" aria-label="Show bids for">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_NFTS}>All NFTs</SelectItem>
                {groups.map(({ nft, bids: nftBids }) => (
                  <SelectItem key={nft.id} value={nft.id}>
                    {nft.name} ({nftBids.length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={sortOrder} onValueChange={(value) => setSortOrder(value as SortOrder)}>
            <SelectTrigger className="h-10 w-full rounded-full sm:w-[160px]" aria-label="Order of bids">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="highest">Highest first</SelectItem>
              <SelectItem value="lowest">Lowest first</SelectItem>
              <SelectItem value="newest">Newest first</SelectItem>
            </SelectContent>
          </Select>
        </>
      }
    >
      <div className="divide-y divide-border">
        {visibleGroups.map(({ nft, bids: nftBids, highest }) => {
          const price = Number(nft.price);
          const share = price > 0 ? Math.round((highest / price) * 100) : null;
          const thumbnail = thumbnails?.[nft.id];

          return (
            <section key={nft.id} className="py-6 first:pt-0 last:pb-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  {thumbnail ? (
                    <img src={thumbnail} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-border object-cover" />
                  ) : (
                    <span className="h-12 w-12 shrink-0 rounded-lg border border-border bg-muted" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-foreground">
                      <Link to={`/nft/${nft.id}`} className="transition-colors hover:text-primary">{nft.name}</Link>
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Listed for {formatEth(price)} ETH · {plural(nftBids.length, "bid")}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground sm:shrink-0 sm:text-right">
                  Best offer{" "}
                  <span className="font-semibold tabular-nums text-foreground">{formatEth(highest)} ETH</span>
                  {share !== null && `, ${share}% of your price`}
                </p>
              </div>

              <ActiveBids
                variant="plain"
                nftId={nft.id}
                ownerId={userId}
                currentUserId={userId}
                bids={nftBids}
                askingPrice={price}
                onBidAccepted={reload}
                onBidDeclined={handleBidDeclined}
              />
            </section>
          );
        })}
      </div>

      {(focused || listedWithoutBids > 0) && (
        <p className="mt-6 border-t border-border pt-5 text-sm text-muted-foreground">
          {focused ? (
            <>
              Showing one NFT.{" "}
              <button
                type="button"
                onClick={() => onFocusChange(null)}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Show the bids on all NFTs
              </button>
            </>
          ) : (
            `${plural(listedWithoutBids, "other listed NFT")} ${listedWithoutBids === 1 ? "has" : "have"} no bids yet.`
          )}
        </p>
      )}
    </Panel>
  );
};

import React, { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { notifications } from "@/utils/notifications";
import { toast } from "@/hooks/use-toast";
import { CheckCircle, Clock, Loader2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/lib/supabase";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { Skeleton } from "@/components/ui/skeleton";
import { acceptBid, declineBid, formatEth, PLATFORM_FEE_PERCENT, HOLD_DAYS } from "@/lib/bids";
import { formatDate } from "@/lib/walletFormat";

interface Bid {
  id: string;
  nft_id?: string;
  bidder_address: string;
  bid_amount: number;
  created_at: string;
  verified: boolean;
}

interface ActiveBidsProps {
  nftId?: string;
  ownerId?: string | null;
  currentUserId?: string | undefined;
  bids?: Bid[];
  onBidAccepted?: () => void;
  onBidDeclined?: () => void;
  /**
   * "card" is a self-contained block with its own title (the NFT page).
   * "plain" is only the rows, for a parent that already provides the heading (the profile).
   */
  variant?: "card" | "plain";
  /** The owner's asking price; lets each bid show how it compares. */
  askingPrice?: number;
}

// Only what is shown
const BID_COLUMNS = 'id, nft_id, bidder_address, bid_amount, created_at, verified';

const sortByAmount = (bids: Bid[]) =>
  [...bids].sort((a, b) => Number(a.bid_amount) - Number(b.bid_amount));

const ActiveBids = ({
  nftId,
  ownerId,
  currentUserId,
  bids: initialBids,
  onBidAccepted,
  onBidDeclined,
  variant = "card",
  askingPrice,
}: ActiveBidsProps = {}) => {
  const { user } = useSecureAuth();
  const queryClient = useQueryClient();
  const [bids, setBids] = useState<Bid[]>(initialBids || []);
  const [isLoading, setIsLoading] = useState(true);
  const [processingBidId, setProcessingBidId] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedBid, setSelectedBid] = useState<Bid | null>(null);

  useEffect(() => {
    const fetchUserBids = async () => {
      if (initialBids) {
        setBids(initialBids);
        setIsLoading(false);
        return;
      }

      if (!nftId && !user?.id) {
        setIsLoading(false);
        setBids([]);
        return;
      }

      try {
        setIsLoading(true);

        if (nftId) {
          const { data: bidData, error: bidError } = await supabase
            .from('nft_bids')
            .select(BID_COLUMNS)
            .eq('nft_id', nftId);

          if (bidError) throw bidError;

          setBids(sortByAmount(bidData || []));
          setIsLoading(false);
          return;
        }

        if (user?.id) {
          const { data: userNfts, error: nftError } = await supabase
            .from('nfts')
            .select('id')
            .eq('owner_id', user.id);

          if (nftError) throw nftError;

          if (!userNfts || userNfts.length === 0) {
            setBids([]);
            setIsLoading(false);
            return;
          }

          const nftIds = userNfts.map(nft => nft.id);

          const { data: bidData, error: bidError } = await supabase
            .from('nft_bids')
            .select(BID_COLUMNS)
            .in('nft_id', nftIds);

          if (bidError) throw bidError;

          setBids(sortByAmount(bidData || []));
        }
      } catch (error) {
        console.error("Error fetching bids:", error);
        notifications.error.bidsLoadFailed(error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserBids();
  }, [initialBids, nftId, user?.id]);

  const isOwner = currentUserId === ownerId || (user?.id && !ownerId);
  const hasBids = bids.length > 0;
  const isPlain = variant === "plain";

  // The sale itself happens in one database transaction: the seller's hold balance is
  // credited, the NFT leaves the collection and the other bids on it are removed.
  const handleAcceptBid = async (bid: Bid) => {
    setProcessingBidId(bid.id);
    try {
      const result = await acceptBid(bid.id);

      if (!result.success) {
        toast({ title: "Sale not completed", description: result.message, variant: "destructive" });
        return;
      }

      // Every bid on the sold NFT is gone: one was accepted, the rest were removed
      setBids(prevBids =>
        prevBids.filter(other => other.id !== bid.id && (!bid.nft_id || other.nft_id !== bid.nft_id))
      );
      queryClient.invalidateQueries({ queryKey: ["balances"] });
      notifications.success.bidAccepted();

      if (onBidAccepted) onBidAccepted();
    } finally {
      setProcessingBidId(null);
    }
  };

  const handleDeclineBid = async (bid: Bid) => {
    setProcessingBidId(bid.id);
    try {
      const result = await declineBid(bid.id);

      if (!result.success) {
        toast({ title: "Bid not declined", description: result.message, variant: "destructive" });
        return;
      }

      setBids(prevBids => prevBids.filter(other => other.id !== bid.id));

      // Both places that render this component show their own confirmation
      if (onBidDeclined) onBidDeclined();
      else notifications.success.bidDeclined();
    } finally {
      setProcessingBidId(null);
    }
  };

  const confirmDialog = (
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirm Sale</AlertDialogTitle>
          <AlertDialogDescription>
            Review the sale details before confirming.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {selectedBid && (
          <div className="mt-2 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <span className="text-muted-foreground">Bid Amount</span>
              <span className="text-right font-medium">{formatEth(selectedBid.bid_amount)} ETH</span>
              <span className="text-muted-foreground">Platform Fee ({PLATFORM_FEE_PERCENT}%)</span>
              <span className="text-right font-medium text-destructive">-{formatEth(selectedBid.bid_amount * (PLATFORM_FEE_PERCENT / 100))} ETH</span>
              <span className="text-muted-foreground">You Receive</span>
              <span className="text-right font-semibold text-primary">{formatEth(selectedBid.bid_amount * (1 - PLATFORM_FEE_PERCENT / 100))} ETH</span>
            </div>
            <div className="rounded-md bg-accent/20 border border-border/50 p-3 text-xs text-muted-foreground">
              On confirmation the NFT leaves your collection and your funds are held
              for {HOLD_DAYS} days before they become available.
            </div>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={!!processingBidId}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (selectedBid) {
                handleAcceptBid(selectedBid);
                setConfirmOpen(false);
              }
            }}
            disabled={!!processingBidId}
          >
            Confirm Sale
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (isPlain) {
    // The parent owns the heading and the empty state; with nothing to list there is nothing to render
    if (isLoading || !hasBids) return null;

    // With several bids to compare, the best one is marked
    const highest = bids.length > 1 ? Math.max(...bids.map((bid) => Number(bid.bid_amount))) : null;

    return (
      <>
        <ul className="mt-2 divide-y divide-border">
          {bids.map((bid) => {
            const share = askingPrice && askingPrice > 0
              ? Math.round((Number(bid.bid_amount) / askingPrice) * 100)
              : null;
            const placedOn = formatDate(bid.created_at);

            return (
              <li key={bid.id} className="flex flex-col gap-3 py-4 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-2">
                    <span className="truncate font-medium text-foreground">{bid.bidder_address}</span>
                    {bid.verified && <Badge variant="secondary" className="shrink-0">Verified</Badge>}
                    {highest !== null && Number(bid.bid_amount) === highest && (
                      <Badge variant="outline" className="shrink-0 border-primary/40 text-primary">Highest</Badge>
                    )}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {placedOn && `Placed ${placedOn}`}
                    {placedOn && share !== null && " · "}
                    {share !== null && `${share}% of your price`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-3 sm:shrink-0 sm:flex-nowrap">
                  <span className="font-display text-lg font-semibold tabular-nums text-foreground">
                    {formatEth(bid.bid_amount)} <span className="text-sm font-medium text-muted-foreground">ETH</span>
                  </span>
                  {isOwner && (
                    <span className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDeclineBid(bid)}
                        disabled={!!processingBidId}
                        className="h-9 rounded-full px-4"
                      >
                        Decline
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => { setSelectedBid(bid); setConfirmOpen(true); }}
                        disabled={!!processingBidId}
                        className="h-9 rounded-full px-4"
                      >
                        {processingBidId === bid.id && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                        Accept
                      </Button>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {confirmDialog}
      </>
    );
  }

  if (isLoading) {
    return (
      <Card className="bg-card/90 border border-border/50 rounded-2xl">
        <CardHeader>
          <CardTitle className="text-xl">Active Bids</CardTitle>
          <CardDescription>Loading your bids...</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="rounded-xl border border-border/50 bg-card/70 p-4">
              <div className="flex items-center justify-between gap-6">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-6 w-24" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-9 w-32 rounded-lg" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (!hasBids) {
    return (
      <Card className="bg-card/90 border border-border/50 rounded-2xl">
        <CardHeader>
          <CardTitle className="text-xl">Active Bids</CardTitle>
          <CardDescription>No active bids for this NFT</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="bg-card/90 border border-border/50 rounded-2xl">
      <CardHeader>
        <CardTitle className="text-xl">Active Bids</CardTitle>
        <CardDescription>
          {isOwner
            ? "Review and accept bids for your NFTs"
            : "Current bids for this NFT"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {bids.map((bid) => (
          <div
            key={bid.id}
            className="group rounded-xl border border-border/50 bg-card/70 p-4 hover:border-primary/40 hover:shadow-[0_0_0_1px_hsl(var(--primary)/0.3),0_10px_30px_-10px_hsl(var(--primary)/0.25)] transition-shadow"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs sm:text-sm truncate max-w-[220px]">
                    {bid.bidder_address}
                  </span>
                  <Badge variant={bid.verified ? "secondary" : "outline"}>
                    {bid.verified ? "Verified" : "Unverified"}
                  </Badge>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <img
                    src="/lovable-uploads/7dcd0dff-e904-44df-813e-caf5a6160621.png"
                    alt="Ethereum logo"
                    className="h-4 w-4"
                  />
                  <span className="text-lg sm:text-xl font-semibold">
                    {formatEth(bid.bid_amount)} ETH
                  </span>
                </div>
                <div className="mt-1 flex items-center text-muted-foreground text-xs sm:text-sm">
                  <Clock className="h-3.5 w-3.5 mr-1" />
                  {new Date(bid.created_at).toLocaleDateString()}
                </div>
              </div>

              {isOwner && (
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() => handleDeclineBid(bid)}
                    className="px-4"
                    disabled={!!processingBidId}
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    Decline
                  </Button>
                  <Button
                    onClick={() => { setSelectedBid(bid); setConfirmOpen(true); }}
                    className="px-4"
                    disabled={!!processingBidId}
                  >
                    {processingBidId === bid.id ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <CheckCircle className="h-4 w-4 mr-2" />
                    )}
                    Confirm Sale
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
        {confirmDialog}
      </CardContent>
    </Card>
  );
};

export default ActiveBids;

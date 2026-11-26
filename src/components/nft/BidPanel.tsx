import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gavel, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { toast } from "@/hooks/use-toast";
import { placeBid, cancelBid, formatEth } from "@/lib/bids";

interface BidPanelProps {
  nftId: string;
  userId: string;
  /** The bidder's available ETH balance; null while it is still loading. */
  balance: number | null;
}

interface MyBid {
  id: string;
  bid_amount: number;
}

/**
 * Lets a buyer make an offer on an NFT listed by another user. The offer is
 * reserved from the buyer's balance until it is accepted, declined or cancelled.
 */
export const BidPanel = ({ nftId, userId, balance }: BidPanelProps) => {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: myBid, isLoading, isError } = useQuery({
    queryKey: ["my-bid", nftId, userId],
    queryFn: async (): Promise<MyBid | null> => {
      const { data, error } = await supabase
        .from("nft_bids")
        .select("id, bid_amount")
        .eq("nft_id", nftId)
        .eq("bidder_id", userId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
    retry: false,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["my-bid", nftId, userId] });
    queryClient.invalidateQueries({ queryKey: ["my-bids", userId] });
    queryClient.invalidateQueries({ queryKey: ["user-balance", userId] });
    queryClient.invalidateQueries({ queryKey: ["balances"] });
  };

  const amountValue = Number(amount);
  const isAmountValid = amount.trim() !== "" && Number.isFinite(amountValue) && amountValue > 0;
  const exceedsBalance = isAmountValid && balance !== null && amountValue > balance;

  const handlePlace = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isAmountValid || exceedsBalance || isSubmitting) return;

    setIsSubmitting(true);
    const result = await placeBid(nftId, amount.trim());
    setIsSubmitting(false);

    if (!result.success) {
      toast({ title: "Bid not placed", description: result.message, variant: "destructive" });
      return;
    }

    setAmount("");
    refresh();
    toast({ title: "Bid placed", description: `${formatEth(amountValue)} ETH is reserved from your balance.` });
  };

  const handleCancel = async () => {
    if (!myBid || isSubmitting) return;

    setIsSubmitting(true);
    const result = await cancelBid(myBid.id);
    setIsSubmitting(false);

    // The bid can be gone already (accepted, declined or refunded), so reload either way
    refresh();

    if (!result.success) {
      toast({ title: "Bid not cancelled", description: result.message, variant: "destructive" });
      return;
    }
    toast({ title: "Bid cancelled", description: `${formatEth(myBid.bid_amount)} ETH is back on your balance.` });
  };

  // Nothing to show until we know whether the user already has a bid here
  if (isLoading || isError) return null;

  return (
    <div className="bg-card/60 backdrop-blur-xl p-8 rounded-2xl border border-border/30 shadow-lg">
      <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
        <Gavel className="h-5 w-5 text-primary" aria-hidden="true" />
        {myBid ? "Your bid" : "Make an offer"}
      </h3>

      {myBid ? (
        <div className="mt-4 space-y-4">
          <p className="text-2xl font-bold text-foreground">{formatEth(myBid.bid_amount)} ETH</p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            This amount is reserved from your balance. It returns to you if you cancel, if the seller
            declines, or if the NFT is sold to someone else.
          </p>
          <Button variant="outline" onClick={handleCancel} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Cancel bid
          </Button>
        </div>
      ) : (
        <form onSubmit={handlePlace} className="mt-4 space-y-3" noValidate>
          <Label htmlFor="bid-amount">Your offer, ETH</Label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              id="bid-amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="0.00"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              disabled={isSubmitting}
              aria-invalid={exceedsBalance}
              aria-describedby="bid-amount-hint"
            />
            <Button type="submit" className="shrink-0" disabled={!isAmountValid || exceedsBalance || isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Place bid
            </Button>
          </div>
          <p id="bid-amount-hint" className={`text-sm leading-relaxed ${exceedsBalance ? "text-destructive" : "text-muted-foreground"}`}>
            {exceedsBalance
              ? `This is more than your balance of ${formatEth(balance)} ETH.`
              : "The amount is reserved from your balance until the seller answers. You can cancel at any time and get it back."}
          </p>
        </form>
      )}
    </div>
  );
};

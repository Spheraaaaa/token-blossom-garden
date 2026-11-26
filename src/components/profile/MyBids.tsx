import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "./Panel";
import { toast } from "@/hooks/use-toast";
import { useMyBids, type MyBidRow } from "@/hooks/useWallet";
import { cancelBid, formatEth } from "@/lib/bids";
import { formatDate } from "@/lib/walletFormat";

interface MyBidsProps {
  userId: string | undefined;
  /** Called after a cancelled bid returned its reserve to the balance. */
  onBalanceChanged?: () => void;
}

/**
 * The user's active bids. Each one holds its amount out of the available
 * balance, so this is where that money is accounted for and can be taken back.
 * Renders nothing when there are no bids.
 */
export const MyBids = ({ userId, onBalanceChanged }: MyBidsProps) => {
  const queryClient = useQueryClient();
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const { data: bids } = useMyBids(userId);

  const handleCancel = async (bid: MyBidRow) => {
    if (cancellingId) return;

    setCancellingId(bid.id);
    const result = await cancelBid(bid.id);
    setCancellingId(null);

    // The bid can be gone already (accepted, declined or refunded), so reload either way
    queryClient.invalidateQueries({ queryKey: ["my-bids", userId] });
    queryClient.invalidateQueries({ queryKey: ["my-bid", bid.nft_id, userId] });
    queryClient.invalidateQueries({ queryKey: ["balances"] });
    onBalanceChanged?.();

    if (!result.success) {
      toast({ title: "Bid not cancelled", description: result.message, variant: "destructive" });
      return;
    }
    toast({ title: "Bid cancelled", description: `${formatEth(bid.bid_amount)} ETH is back on your balance.` });
  };

  if (!bids || bids.length === 0) return null;

  const reserved = bids.reduce((sum, bid) => sum + Number(bid.bid_amount), 0);

  return (
    <Panel
      title="Your bids"
      description={`${formatEth(reserved)} ETH reserved from your balance in ${bids.length} active ${bids.length === 1 ? "bid" : "bids"}. Cancel a bid to get its amount back.`}
    >
      <ul className="divide-y divide-border">
        {bids.map((bid) => {
          const placedOn = formatDate(bid.created_at);

          return (
            <li key={bid.id} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <Link
                  to={`/nft/${bid.nft_id}`}
                  className="block truncate font-medium text-foreground transition-colors hover:text-primary"
                >
                  {bid.nft?.name ?? "NFT"}
                </Link>
                {placedOn && <p className="text-sm text-muted-foreground">Placed {placedOn}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <span className="font-display text-lg font-semibold tabular-nums text-foreground">
                  {formatEth(bid.bid_amount)} <span className="text-sm font-medium text-muted-foreground">ETH</span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => handleCancel(bid)}
                  disabled={cancellingId !== null}
                >
                  {cancellingId === bid.id && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  Cancel
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
};

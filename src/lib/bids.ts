import { supabase } from "@/lib/supabase";

// Mirror the values used by the accept_bid database function
export const PLATFORM_FEE_PERCENT = 2.5;
export const HOLD_DAYS = 15;

export interface BidActionResult {
  success: boolean;
  message: string;
}

// Every bid operation is one database function, so the money and the bid row
// change together or not at all. The client never writes to nft_bids directly.
const callBidFunction = async (
  name: "place_bid" | "cancel_bid" | "accept_bid" | "decline_bid",
  args: Record<string, string>
): Promise<BidActionResult> => {
  try {
    const { data, error } = await supabase.rpc(name, args);
    if (error) return { success: false, message: error.message };
    if (data && typeof data === "object" && "success" in data) {
      return { success: data.success === true, message: String(data.message ?? "") };
    }
    return { success: false, message: "Unexpected response from the server" };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Network error" };
  }
};

/** Reserves `amount` ETH from the caller's balance as a bid. The amount is sent as typed, not as a float. */
export const placeBid = (nftId: string, amount: string) =>
  callBidFunction("place_bid", { p_nft_id: nftId, p_amount: amount });

/** The bidder takes the bid back; the reserve returns to their balance. */
export const cancelBid = (bidId: string) => callBidFunction("cancel_bid", { p_bid_id: bidId });

/** The NFT owner sells to this bidder; every other bid on the NFT is refunded. */
export const acceptBid = (bidId: string) => callBidFunction("accept_bid", { bid_id: bidId });

/** The NFT owner rejects the bid; the reserve returns to the bidder. */
export const declineBid = (bidId: string) => callBidFunction("decline_bid", { bid_id: bidId });

/** ETH amount without float noise or trailing zeros. */
export const formatEth = (amount: number | string | null | undefined) => {
  const value = Number(amount ?? 0);
  return Number.isFinite(value) ? parseFloat(value.toFixed(8)).toString() : "0";
};

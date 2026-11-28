import { supabase } from "@/lib/supabase";
import { failureText } from "@/utils/notifications";

// Mirror the values used by the accept_bid database function
export const PLATFORM_FEE_PERCENT = 2.5;
export const HOLD_DAYS = 15;

export interface BidActionResult {
  success: boolean;
  message: string;
}

// Bids are sample rows added in the database (the site is a demo); the owner of an
// NFT can only accept or decline them. Both are database functions, so the balance,
// the NFT and the bid row change together or not at all.
const callBidFunction = async (
  name: "accept_bid" | "decline_bid",
  args: Record<string, string>
): Promise<BidActionResult> => {
  // The database function words its own refusals ("This bid no longer exists") for the
  // visitor. A failed call has only a technical message, so it gets plain words here.
  const notProcessed = "The server couldn't process this. Nothing was changed. Please try again.";
  try {
    const { data, error } = await supabase.rpc(name, args);
    if (error) return { success: false, message: failureText(error, notProcessed) };
    if (data && typeof data === "object" && "success" in data) {
      return { success: data.success === true, message: String(data.message || notProcessed) };
    }
    return { success: false, message: "The server's answer could not be read. Reload the page to see whether it went through." };
  } catch (error) {
    return { success: false, message: failureText(error, notProcessed) };
  }
};

/** The NFT owner sells at this bid; the other bids on the NFT are removed. */
export const acceptBid = (bidId: string) => callBidFunction("accept_bid", { bid_id: bidId });

/** The NFT owner rejects the bid. */
export const declineBid = (bidId: string) => callBidFunction("decline_bid", { bid_id: bidId });

/** ETH amount without float noise or trailing zeros. */
export const formatEth = (amount: number | string | null | undefined) => {
  const value = Number(amount ?? 0);
  return Number.isFinite(value) ? parseFloat(value.toFixed(8)).toString() : "0";
};

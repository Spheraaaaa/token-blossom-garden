import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { fetchExchangeRate } from "@/utils/exchangeRate";
import type { UserData } from "@/types/user";

export interface MyBidRow {
  id: string;
  nft_id: string;
  bid_amount: number;
  created_at: string | null;
  nft: { name: string } | null;
}

/** The signed-in user's active bids. Each one holds its amount out of the available balance. */
export const useMyBids = (userId: string | undefined) =>
  useQuery({
    queryKey: ["my-bids", userId],
    queryFn: async (): Promise<MyBidRow[]> => {
      const { data, error } = await supabase
        .from("nft_bids")
        .select("id, nft_id, bid_amount, created_at, nft:nfts(name)")
        .eq("bidder_id", userId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as unknown as MyBidRow[];
    },
    enabled: !!userId,
    retry: false,
  });

export interface WalletSummary {
  /** USD for one ETH; null while it is loading or unavailable. */
  rate: number | null;
  /** ETH reserved in the user's active bids. */
  reservedEth: number;
  /** Estimated dollar value of each part of the wallet; null when the rate is unknown. */
  usd: { available: number; hold: number; bids: number; total: number } | null;
}

const RATE_REFRESH_MS = 5 * 60 * 1000;

/**
 * What the wallet is worth and what it is made of. USDT is counted at one dollar;
 * without an ETH rate there is no estimate at all rather than a guessed one.
 */
export const useWalletSummary = (userData: UserData | null): WalletSummary => {
  const { data: rate = null } = useQuery({
    queryKey: ["eth-usd-rate"],
    queryFn: fetchExchangeRate,
    staleTime: RATE_REFRESH_MS,
    refetchInterval: RATE_REFRESH_MS,
  });
  const { data: bids } = useMyBids(userData?.id);

  const reservedEth = (bids ?? []).reduce((sum, bid) => sum + Number(bid.bid_amount), 0);

  if (rate === null) return { rate, reservedEth, usd: null };

  const number = (value: string | undefined) => Number(value || 0);
  const available = number(userData?.balance) * rate + number(userData?.usdt_balance);
  const hold = number(userData?.frozen_balance) * rate + number(userData?.frozen_usdt_balance);
  const inBids = reservedEth * rate;

  return {
    rate,
    reservedEth,
    usd: { available, hold, bids: inBids, total: available + hold + inBids },
  };
};

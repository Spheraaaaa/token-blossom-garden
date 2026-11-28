import { useQuery } from "@tanstack/react-query";
import { fetchExchangeRate } from "@/utils/exchangeRate";
import type { UserData } from "@/types/user";

export interface WalletSummary {
  /** USD for one ETH; null while it is loading or unavailable. */
  rate: number | null;
  /** Estimated dollar value of each part of the wallet; null when the rate is unknown. */
  usd: { available: number; hold: number; total: number } | null;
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

  if (rate === null) return { rate, usd: null };

  const number = (value: string | undefined) => Number(value || 0);
  const available = number(userData?.balance) * rate + number(userData?.usdt_balance);
  const hold = number(userData?.frozen_balance) * rate + number(userData?.frozen_usdt_balance);

  return { rate, usd: { available, hold, total: available + hold } };
};

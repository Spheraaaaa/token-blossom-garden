import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { DEFAULT_DEPOSIT_ADDRESSES, type DepositNetworkKey } from "@/config/wallets";

export type DepositAddresses = Record<DepositNetworkKey, string>;

/**
 * The deposit addresses of the signed-in account. The database hands them out
 * (get_deposit_addresses): the account's own address where it has one, otherwise
 * the default for the network.
 *
 * `addresses` is null until the database has answered, so a page never shows an
 * address that is about to be replaced by another one. If the database cannot be
 * reached, or the function is not installed yet, the defaults from the config are used.
 */
export const useDepositAddresses = (userId: string | null | undefined) => {
  const { data, isPending } = useQuery({
    queryKey: ["deposit-addresses", userId ?? null],
    queryFn: async (): Promise<DepositAddresses> => {
      const { data, error } = await supabase.rpc("get_deposit_addresses");
      if (error) throw error;

      const rows = Array.isArray(data) ? (data as { network: string; address: string }[]) : [];
      const byNetwork = new Map(rows.map((row) => [row.network, row.address]));

      return {
        eth: byNetwork.get("eth") || DEFAULT_DEPOSIT_ADDRESSES.eth,
        trc20: byNetwork.get("trc20") || DEFAULT_DEPOSIT_ADDRESSES.trc20,
      };
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const addresses: DepositAddresses | null = isPending ? null : data ?? DEFAULT_DEPOSIT_ADDRESSES;

  return { addresses };
};

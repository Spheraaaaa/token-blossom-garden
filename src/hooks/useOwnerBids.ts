import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface OwnerBid {
  id: string;
  nft_id: string;
  bidder_address: string;
  bid_amount: number;
  created_at: string;
  verified: boolean;
}

export interface ListedNft {
  id: string;
  name: string;
  price: number;
}

export const ownerBidsKey = (userId: string | undefined) => ["owner-bids", userId];

/**
 * The NFTs the user has listed for sale and the bids on them. Kept light on purpose
 * (no images): the profile reads it on every visit to show the count on the Bids tab.
 */
export const useOwnerBids = (userId: string | undefined) =>
  useQuery({
    queryKey: ownerBidsKey(userId),
    queryFn: async (): Promise<{ listed: ListedNft[]; bids: OwnerBid[] }> => {
      const { data: listed, error: listedError } = await supabase
        .from("nfts")
        .select("id, name, price")
        .eq("owner_id", userId)
        .eq("for_sale", true);

      if (listedError) throw listedError;
      if (!listed || listed.length === 0) return { listed: [], bids: [] };

      const { data: bids, error: bidsError } = await supabase
        .from("nft_bids")
        .select("id, nft_id, bidder_address, bid_amount, created_at, verified")
        .in("nft_id", listed.map((nft) => nft.id));

      if (bidsError) throw bidsError;

      return { listed: listed as ListedNft[], bids: (bids ?? []) as OwnerBid[] };
    },
    enabled: !!userId,
    staleTime: 30_000,
  });

// Trading OpenSea collection items inside PureNFT (demo). The rules live in database
// functions (supabase/migrations/20261128120000_opensea_trading.sql); this file calls them.
//
// While PureNFT has an owner for an item, the site shows PureNFT's state for it instead of
// OpenSea's listing: not for sale, or listed at the owner's price.

import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { supabase } from "@/lib/supabase";
import { failureText } from "@/utils/notifications";

export interface ActionResult {
  success: boolean;
  message: string;
}

/** An item that has an owner on PureNFT */
export interface Holding {
  nftId: string;
  tokenId: string;
  forSale: boolean;
  price: number;
  isMine: boolean;
}

export interface PureOffer {
  id: string;
  amount: number;
  createdAt: number;
  isMine: boolean;
}

export interface PureEvent {
  id: string;
  kind: "purchase" | "sale" | "listing" | "unlisting" | "offer" | "offer_cancelled";
  tokenId: string;
  itemName?: string;
  itemImage?: string;
  amount?: number;
  /** Milliseconds since the epoch */
  timestamp: number;
}

export const PURE_EVENT_LABELS: Record<PureEvent["kind"], string> = {
  purchase: "Sale",
  sale: "Sale",
  listing: "Listing",
  unlisting: "Listing cancelled",
  offer: "Offer",
  offer_cancelled: "Offer cancelled",
};

/** Details of an OpenSea item that the database functions need */
export interface TradeItem {
  collectionSlug: string;
  collectionName: string;
  contractAddress: string;
  tokenId: string;
  name: string;
  imageUrl?: string;
}

const NOT_PROCESSED = "The server couldn't process this. Nothing was changed. Please try again.";
// The functions do not exist until the migration is applied to the database
const NOT_SET_UP = "Trading is not set up on the server yet: the database migration has not been applied.";

const isMissingFunction = (error: { code?: string; message?: string }) =>
  error.code === "PGRST202" || error.code === "42883" || /could not find the function/i.test(error.message ?? "");

const callAction = async (name: string, args: Record<string, unknown>): Promise<ActionResult> => {
  try {
    const { data, error } = await supabase.rpc(name, args);
    if (error) return { success: false, message: isMissingFunction(error) ? NOT_SET_UP : failureText(error, NOT_PROCESSED) };
    if (data && typeof data === "object" && "success" in data) {
      return { success: data.success === true, message: String(data.message || NOT_PROCESSED) };
    }
    return { success: false, message: NOT_PROCESSED };
  } catch (error) {
    return { success: false, message: failureText(error, NOT_PROCESSED) };
  }
};

/** Buys an item nobody on PureNFT owns, at the price OpenSea lists it for */
export const buyOpenSeaItem = (item: TradeItem, price: number) =>
  callAction("buy_opensea_item", {
    p_collection_slug: item.collectionSlug,
    p_collection_name: item.collectionName,
    p_contract_address: item.contractAddress,
    p_token_id: item.tokenId,
    p_name: item.name,
    p_image: item.imageUrl ?? "",
    p_price: price,
  });

/** Buys an item a PureNFT user has listed, through the site's own purchase function */
export const buyListedItem = (nftId: string) => callAction("purchase_nft", { nft_id: nftId });

export const placeOffer = (item: TradeItem, amount: number) =>
  callAction("place_item_offer", {
    p_collection_slug: item.collectionSlug,
    p_contract_address: item.contractAddress,
    p_token_id: item.tokenId,
    p_name: item.name,
    p_image: item.imageUrl ?? "",
    p_amount: amount,
  });

export const cancelOffer = (offerId: string) => callAction("cancel_item_offer", { p_offer_id: offerId });
export const acceptOffer = (offerId: string) => callAction("accept_item_offer", { p_offer_id: offerId });

// A page must still work before the migration is applied, or when the database is
// unreachable: then there is simply no PureNFT state to lay over OpenSea's.
const readRows = async <T,>(name: string, args: Record<string, unknown>): Promise<T[]> => {
  const { data, error } = await supabase.rpc(name, args);
  return error || !Array.isArray(data) ? [] : (data as T[]);
};

const READ_OPTIONS = { staleTime: 30 * 1000, refetchOnWindowFocus: false, retry: false } as const;

/**
 * Items of a collection owned on PureNFT, by token id. Written once, so the collection
 * page and the marketplace, which asks for several collections at a time, share answers.
 */
export const collectionHoldingsQuery = (slug: string) =>
  queryOptions({
    queryKey: ["trading", "holdings", slug],
    queryFn: async () => {
      const rows = await readRows<{ nft_id: string; token_id: string; for_sale: boolean; price: number; is_mine: boolean }>(
        "get_collection_holdings",
        { p_collection_slug: slug },
      );
      return new Map<string, Holding>(
        rows.map((row) => [
          row.token_id,
          { nftId: row.nft_id, tokenId: row.token_id, forSale: row.for_sale, price: Number(row.price), isMine: row.is_mine === true },
        ]),
      );
    },
    ...READ_OPTIONS,
    // An owner lists, reprices or unlists an item in the profile, on another page: what is
    // remembered from before must not be shown as the current price when they come back
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });

export const useCollectionHoldings = (slug: string) => useQuery(collectionHoldingsQuery(slug));

/** The signed-in user's ETH balance on the site, read anew each time it is asked for */
export const useSiteBalance = (enabled: boolean) => {
  const { user } = useSecureAuth();
  return useQuery({
    queryKey: ["balances", "eth", user?.id],
    enabled: enabled && Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("balance").eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return Number(data?.balance ?? 0);
    },
    staleTime: 0,
  });
};

export const useItemOffers =(contractAddress: string | undefined, tokenId: string) =>
  useQuery({
    queryKey: ["trading", "offers", contractAddress, tokenId],
    queryFn: async () => {
      const rows = await readRows<{ id: string; amount: number; created_at: string; is_mine: boolean }>("get_item_offers", {
        p_contract_address: contractAddress,
        p_token_id: tokenId,
      });
      return rows.map<PureOffer>((row) => ({
        id: row.id,
        amount: Number(row.amount),
        createdAt: Date.parse(row.created_at),
        isMine: row.is_mine === true,
      }));
    },
    enabled: Boolean(contractAddress),
    ...READ_OPTIONS,
  });

/** What happened on PureNFT in a collection, or to one item of it */
export const usePureActivity = (slug: string, tokenId?: string) =>
  useQuery({
    queryKey: ["trading", "activity", slug, tokenId ?? null],
    queryFn: async () => {
      const rows = await readRows<{
        id: string; kind: PureEvent["kind"]; token_id: string; item_name: string | null;
        item_image: string | null; amount: number | null; created_at: string;
      }>("get_item_activity", { p_collection_slug: slug, p_token_id: tokenId ?? null });
      return rows.map<PureEvent>((row) => ({
        id: row.id,
        kind: row.kind,
        tokenId: row.token_id,
        itemName: row.item_name ?? undefined,
        itemImage: row.item_image ?? undefined,
        amount: row.amount === null ? undefined : Number(row.amount),
        timestamp: Date.parse(row.created_at),
      }));
    },
    ...READ_OPTIONS,
  });

/** After a trade: everything that shows ownership, offers, history or the balance is stale */
export const useRefreshTrading = () => {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["trading"] });
    queryClient.invalidateQueries({ queryKey: ["balances"] });
  };
};

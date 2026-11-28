import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OfferDialog } from "@/components/collections/OfferDialog";
import { PurchaseDialog } from "@/components/collections/PurchaseDialog";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useToast } from "@/hooks/use-toast";
import { EMPTY, formatAmount, formatMoment, formatUsd, timeAgo } from "@/lib/collectionFormat";
import type { Amount, CollectionDetail, ItemDetail, ItemListing } from "@/lib/opensea";
import {
  acceptOffer,
  buyListedItem,
  buyOpenSeaItem,
  cancelOffer,
  placeOffer,
  useCollectionHoldings,
  useItemOffers,
  useRefreshTrading,
  type ActionResult,
  type TradeItem,
} from "@/lib/trading";
import { cn } from "@/lib/utils";

interface ItemTradeProps {
  slug: string;
  identifier: string;
  collection?: CollectionDetail;
  detail?: ItemDetail | null;
  listing?: ItemListing | null;
  listingPending: boolean;
  listingFailed: boolean;
  lastSale?: Amount | null;
  floor?: Amount;
}

// The site's balance is in ETH, so that is what an item is paid and offered in
const SITE_CURRENCY = "ETH";

const OUTLINE = "rounded-full border-border bg-transparent hover:border-primary/50 hover:bg-transparent hover:text-primary";

/**
 * Price, buying and offers for one item. OpenSea says what the item is listed for; once
 * someone on PureNFT owns it, PureNFT's own state takes over: not for sale, or listed at
 * the owner's price. Trades are settled in the site's demo balance.
 */
export const ItemTrade = ({
  slug,
  identifier,
  collection,
  detail,
  listing,
  listingPending,
  listingFailed,
  lastSale,
  floor,
}: ItemTradeProps) => {
  const { user } = useSecureAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const refresh = useRefreshTrading();
  const holdings = useCollectionHoldings(slug);
  const offers = useItemOffers(collection?.contractAddress, identifier);

  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);

  const holding = holdings.data?.get(identifier);
  const price: Amount | undefined = holding
    ? holding.forSale
      ? { value: holding.price, symbol: SITE_CURRENCY }
      : undefined
    : listing?.price;
  const isMine = holding?.isMine === true;
  const payable = price?.symbol === SITE_CURRENCY;
  const listingCurrency = collection?.listingCurrency;
  const usd = price && listingCurrency && price.symbol === listingCurrency.symbol ? price.value * listingCurrency.usdPrice : undefined;

  const tradeItem: TradeItem | undefined =
    collection?.contractAddress && detail
      ? {
          collectionSlug: slug,
          collectionName: collection.name,
          contractAddress: collection.contractAddress,
          tokenId: identifier,
          name: detail.name,
          imageUrl: detail.imageUrl,
        }
      : undefined;

  const signInFirst = () => {
    // Come back to this item after signing in
    localStorage.setItem("redirectAfterLogin", window.location.pathname);
    navigate("/login");
  };

  const run = async (action: () => Promise<ActionResult>, done: string, note: string) => {
    setBusy(true);
    const result = await action();
    setBusy(false);
    if (result.success) {
      toast({ title: done, description: note, variant: "success" });
      refresh();
    } else {
      toast({ title: "Not completed", description: result.message, variant: "destructive" });
    }
    return result.success;
  };

  // Buying opens a dialog that shows what is paid and what it leaves on the balance
  const buy = () => {
    if (!user) return signInFirst();
    if (price && tradeItem) setDialogOpen(true);
  };

  const confirmBuy = async () => {
    if (!price || !tradeItem) return;
    await run(
      () => (holding ? buyListedItem(holding.nftId) : buyOpenSeaItem(tradeItem, price.value)),
      "Item bought",
      "It is in your profile, under NFTs.",
    );
    setDialogOpen(false);
  };

  // The dialog stays open when the offer is refused, so the amount can be corrected
  const submitOffer = async (amount: number) => {
    if (!tradeItem || !(amount > 0)) return;
    if (await run(() => placeOffer(tradeItem, amount), "Offer made", "The amount is reserved until the offer is accepted or you cancel it.")) {
      setOfferOpen(false);
    }
  };

  const myOffer = offers.data?.find((offer) => offer.isMine)?.amount;

  const status = isMine
    ? holding.forSale ? "Listed by you" : "You own this item"
    : price
      ? "Listed for"
      : holding
        ? "Not listed"
        : listingFailed ? "Price unavailable" : "Not listed";

  const note = isMine
    ? holding.forSale
      ? "Your listing is active on PureNFT."
      : "It is in your profile. List it to sell it."
    : holding
      ? "A PureNFT user owns this item and is not selling it right now."
      : listingFailed
        ? "We couldn't load this item's listing."
        : "The owner is not selling this item right now.";

  return (
    <section className={cn("rounded-2xl border bg-card p-5", price ? "border-primary/40" : "border-border")}>
      {listingPending || holdings.isPending ? (
        <>
          <Skeleton className="h-4 w-20" />
          <Skeleton className="mt-3 h-9 w-44" />
          <Skeleton className="mt-3 h-4 w-52" />
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-sm text-muted-foreground">{status}</h2>
            <p className="text-xs tabular-nums text-muted-foreground">
              {holding ? "On PureNFT" : listing?.expiresAt ? `Expires ${formatMoment(listing.expiresAt)}` : ""}
            </p>
          </div>

          {price ? (
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2.5">
              <span className="font-display text-3xl font-bold tabular-nums text-foreground">{formatAmount(price)}</span>
              {usd !== undefined && <span className="text-sm tabular-nums text-muted-foreground">≈ {formatUsd(usd)}</span>}
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{note}</p>
          )}

          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-muted-foreground">
            <span>Last: {lastSale ? formatAmount(lastSale) : EMPTY}</span>
            <span>Floor: {formatAmount(floor)}</span>
          </p>
        </>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {isMine ? (
          <Button asChild variant="outline" className={cn("h-11 flex-1 px-5", OUTLINE)}>
            <Link to={holding.forSale ? "/profile?tab=nft" : `/sell-nft/${holding.nftId}`}>
              {holding.forSale ? "Manage in profile" : "List for sale"}
            </Link>
          </Button>
        ) : (
          <>
            {price && (
              <button
                type="button"
                onClick={buy}
                disabled={busy || !payable || !tradeItem}
                title={payable ? undefined : `Only items priced in ${SITE_CURRENCY} can be bought with the site balance`}
                className="btn-brand inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold disabled:pointer-events-none disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Buy now
              </button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => (user ? setOfferOpen(true) : signInFirst())}
              disabled={busy || !tradeItem}
              className={cn("h-11 px-5", OUTLINE, !price && "flex-1")}
            >
              Make offer
            </Button>
          </>
        )}
      </div>

      {price && !payable && !isMine && (
        <p className="mt-2 text-xs text-muted-foreground">
          This listing is priced in {price.symbol}. The site balance is in {SITE_CURRENCY}, so it can only take an offer.
        </p>
      )}

      {offers.data && offers.data.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <h3 className="text-sm font-medium text-foreground">Offers on PureNFT</h3>
          <ul className="mt-1 divide-y divide-border/60">
            {offers.data.map((offer) => (
              <li key={offer.id} className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-sm">
                <span className="font-medium tabular-nums text-foreground">
                  {formatAmount({ value: offer.amount, symbol: SITE_CURRENCY })}
                  {offer.isMine && <span className="ml-2 font-normal text-primary">yours</span>}
                </span>
                <span className="flex items-center gap-3 text-muted-foreground">
                  {timeAgo(offer.createdAt)}
                  {offer.isMine && (
                    <Button variant="outline" disabled={busy} className={cn("h-8 px-3", OUTLINE)}
                      onClick={() => run(() => cancelOffer(offer.id), "Offer cancelled", "The reserved amount is back on your balance.")}>
                      Cancel
                    </Button>
                  )}
                  {isMine && !offer.isMine && (
                    <Button disabled={busy} className="h-8 rounded-full px-3"
                      onClick={() => run(() => acceptOffer(offer.id), "Offer accepted", "The item is sold. The proceeds are on hold in your wallet.")}>
                      Accept
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {price && detail && (
        <PurchaseDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          lines={[{ identifier, name: detail.name, imageUrl: detail.imageUrl, price }]}
          collectionName={collection?.name}
          listingCurrency={listingCurrency}
          busy={busy}
          onConfirm={confirmBuy}
        />
      )}

      {detail && !isMine && (
        <OfferDialog
          open={offerOpen}
          onOpenChange={setOfferOpen}
          item={{ name: detail.name, imageUrl: detail.imageUrl }}
          collectionName={collection?.name}
          listingCurrency={listingCurrency}
          listedFor={price}
          floor={floor}
          lastSale={lastSale}
          currentOffer={myOffer}
          busy={busy}
          onSubmit={submitOffer}
        />
      )}
    </section>
  );
};

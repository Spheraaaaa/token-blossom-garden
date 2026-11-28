import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TokenIcon } from "@/components/icons/TokenIcon";
import { formatEth } from "@/lib/bids";
import { cn } from "@/lib/utils";

interface OwnedNFTCardProps {
  id: string;
  name: string;
  image: string;
  price: string;
  creator: string;
  isForSale: boolean;
  viewMode: "grid" | "list";
  /** The item's own page */
  detailUrl: string;
  /** The page of its collection, for items that come from one */
  collectionUrl?: string;
  /** Active bids on this NFT and the highest of them. */
  bidCount: number;
  topBid: number | null;
  onCancelSale: (id: string) => Promise<void>;
  onUpdatePrice: (id: string, price: string) => Promise<void>;
  onShowBids: (id: string) => void;
}

const OUTLINE = "h-9 rounded-full border-border bg-transparent px-2 text-sm hover:bg-transparent";

interface PriceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  image: string;
  price: string;
  onSave: (price: string) => Promise<void>;
}

/** Asks for the new price of a listed NFT, next to the price it has now */
const PriceDialog = ({ open, onOpenChange, name, image, price, onSave }: PriceDialogProps) => {
  const [text, setText] = useState(price);
  const [saving, setSaving] = useState(false);

  // Each opening starts from the current price
  useEffect(() => {
    if (open) setText(formatEth(price));
  }, [open, price]);

  const value = Number(text);
  const valid = value > 0;
  const unchanged = valid && value === Number(price);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || unchanged || saving) return;
    setSaving(true);
    await onSave(formatEth(value));
    setSaving(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="block max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overflow-x-hidden rounded-2xl border-border bg-card bg-none p-0 ring-0 backdrop-blur-none sm:max-w-[420px]">
        <DialogHeader className="space-y-0 px-5 pb-4 pr-16 pt-6 text-left sm:px-6 sm:pr-16">
          <DialogTitle className="font-display text-xl font-semibold leading-tight text-foreground">Edit price</DialogTitle>
          <DialogDescription className="mt-1.5 text-sm text-muted-foreground">
            Buyers see the new price as soon as you save it
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} noValidate className="px-5 pb-6 sm:px-6">
          <div className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5">
            <img src={image} alt="" className="h-12 w-12 shrink-0 rounded-lg bg-muted object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground" title={name}>
                {name}
              </p>
              <p className="text-xs tabular-nums text-muted-foreground">Listed for {formatEth(price)} ETH</p>
            </div>
          </div>

          <label htmlFor="new-price" className="mt-5 block text-sm font-medium text-foreground">
            New price
          </label>
          <div className="relative mt-2">
            <input
              id="new-price"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={text}
              onChange={(event) => setText(event.target.value)}
              disabled={saving}
              className="h-14 w-full rounded-xl border border-border bg-background pl-4 pr-16 font-display text-2xl font-semibold tabular-nums text-foreground focus-visible:border-primary/60 focus-visible:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-foreground">
              ETH
            </span>
          </div>

          <div className="mt-5 flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
              className="h-12 rounded-full border-border bg-transparent px-6 hover:border-primary/50 hover:bg-transparent hover:text-primary"
            >
              Cancel
            </Button>
            <button
              type="submit"
              disabled={saving || !valid || unchanged}
              className="btn-brand inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold disabled:pointer-events-none disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {saving ? "Saving..." : !valid ? "Enter a price" : unchanged ? "Same as now" : `List for ${formatEth(value)} ETH`}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

/**
 * One NFT the signed-in user owns, with the actions an owner has: sell it,
 * change the price, take it off sale, and see the bids placed on it.
 */
export const OwnedNFTCard = ({
  id,
  name,
  image,
  price,
  creator,
  isForSale,
  viewMode,
  detailUrl,
  collectionUrl,
  bidCount,
  topBid,
  onCancelSale,
  onUpdatePrice,
  onShowBids,
}: OwnedNFTCardProps) => {
  const navigate = useNavigate();
  const [priceDialogOpen, setPriceDialogOpen] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);

  const isGrid = viewMode === "grid";

  const handleCancelSale = async () => {
    await onCancelSale(id);
    setShowCancelDialog(false);
  };

  const title = (
    <Link
      to={detailUrl}
      title={name}
      className="block truncate text-sm font-medium text-foreground transition-colors hover:text-primary"
    >
      {name}
    </Link>
  );

  const origin = collectionUrl ? (
    <Link to={collectionUrl} className="block truncate text-xs text-muted-foreground transition-colors hover:text-primary">
      {creator}
    </Link>
  ) : (
    <p className="truncate text-xs text-muted-foreground">by {creator}</p>
  );

  // An item that is not for sale keeps the price it last had: said as such, and quieter
  const priceBlock = (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {isForSale ? "Price" : "Last price"}
      </p>
      <p className="mt-0.5 flex items-center gap-1.5">
        <TokenIcon token="eth" className={cn("h-4 w-4 shrink-0", !isForSale && "opacity-60")} />
        <span
          className={cn(
            "truncate font-display text-base font-semibold tabular-nums",
            isForSale ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {formatEth(price)}
          <span className="ml-1 font-sans text-xs font-medium text-muted-foreground">ETH</span>
        </span>
      </p>
    </div>
  );

  // What the bids are doing, said on the card itself instead of behind a click
  const bidsLine = !isForSale ? (
    <p className="truncate text-xs text-muted-foreground">Not for sale</p>
  ) : bidCount > 0 ? (
    <button
      type="button"
      onClick={() => onShowBids(id)}
      className="block max-w-full truncate text-left text-xs font-medium text-primary underline-offset-4 hover:underline"
    >
      {bidCount} {bidCount === 1 ? "bid" : "bids"}
      {topBid !== null && ` · top ${formatEth(topBid)} ETH`}
    </button>
  ) : (
    <p className="truncate text-xs text-muted-foreground">No bids yet</p>
  );

  const listedChip = (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-background/85 px-2 py-0.5 text-[11px] font-semibold leading-5 text-foreground shadow-md shadow-black/30 backdrop-blur-sm">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
      Listed
    </span>
  );

  const editButton = (
    <Button variant="outline" onClick={() => setPriceDialogOpen(true)} className={cn(OUTLINE, "hover:border-primary/50 hover:text-primary")}>
      Edit price
    </Button>
  );

  const unlistButton = (
    <Button
      variant="outline"
      onClick={() => setShowCancelDialog(true)}
      className={cn(OUTLINE, "text-muted-foreground hover:border-red-400/50 hover:text-red-400")}
    >
      Unlist
    </Button>
  );

  const sellButton = (
    <button
      type="button"
      onClick={() => navigate(`/sell-nft/${id}`)}
      className="btn-brand inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold"
    >
      <Tag className="h-3.5 w-3.5" aria-hidden="true" />
      List for sale
    </button>
  );

  const dialogs = (
    <>
      <PriceDialog
        open={priceDialogOpen}
        onOpenChange={setPriceDialogOpen}
        name={name}
        image={image}
        price={price}
        onSave={(next) => onUpdatePrice(id, next)}
      />

      <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Take this NFT off sale?</AlertDialogTitle>
            <AlertDialogDescription>
              "{name}" will no longer be for sale. It stays in your collection, and you can list it again at any time.
              {bidCount > 0 && ` The ${bidCount === 1 ? "bid" : `${bidCount} bids`} on it will be removed.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep listed</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleCancelSale}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Take off sale
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  if (isGrid) {
    return (
      <article className="group flex min-w-0 flex-col rounded-xl border border-border bg-background/40 p-2 transition-colors hover:border-primary/40">
        <Link to={detailUrl} className="relative block overflow-hidden rounded-lg bg-muted" aria-label={name}>
          <img
            src={image}
            alt=""
            loading="lazy"
            className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {isForSale && <span className="absolute left-2 top-2">{listedChip}</span>}
        </Link>

        <div className="flex min-w-0 flex-1 flex-col px-1 pb-1 pt-2.5">
          {title}
          {origin}

          <div className="mt-2.5">{priceBlock}</div>
          {/* On phones every button is at least 42px tall: the line keeps that height in all cards */}
          <div className="mt-1 flex min-h-[42px] items-center md:min-h-5">{bidsLine}</div>

          <div className="mt-auto pt-3">
            {isForSale ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {editButton}
                {unlistButton}
              </div>
            ) : (
              sellButton
            )}
          </div>
        </div>

        {dialogs}
      </article>
    );
  }

  return (
    <article className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-5">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Link to={detailUrl} className="block h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted" aria-label={name}>
          <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <div className="min-w-0">{title}</div>
            {isForSale && <span className="shrink-0">{listedChip}</span>}
          </div>
          {origin}
          <div className="mt-0.5">{bidsLine}</div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 sm:shrink-0 sm:justify-end sm:gap-6">
        <div className="sm:w-28">{priceBlock}</div>
        <div className="flex w-40 shrink-0 items-center gap-2 [&>*]:flex-1">
          {isForSale ? (
            <>
              {editButton}
              {unlistButton}
            </>
          ) : (
            sellButton
          )}
        </div>
      </div>

      {dialogs}
    </article>
  );
};

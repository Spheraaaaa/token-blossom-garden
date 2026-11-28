import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EMPTY, formatAmount, formatUsd } from "@/lib/collectionFormat";
import type { Amount, CollectionDetail } from "@/lib/opensea";
import { useSiteBalance } from "@/lib/trading";

interface OfferDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: { name: string; imageUrl?: string };
  collectionName?: string;
  listingCurrency: CollectionDetail["listingCurrency"];
  /** What the item is listed for, when it is listed */
  listedFor?: Amount;
  floor?: Amount;
  lastSale?: Amount | null;
  /** The user's offer on this item that is still open: a new one replaces it */
  currentOffer?: number;
  /** True while the offer is being placed */
  busy: boolean;
  onSubmit: (amount: number) => void;
}

// The site's balance is in ETH, so that is what an offer is made in
const SITE_CURRENCY = "ETH";

const eth = (value: number) => formatAmount({ value, symbol: SITE_CURRENCY });
const trim = (value: number) => Number(value.toFixed(4));

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0 rounded-xl border border-border px-3 py-2">
    <dt className="truncate text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 truncate text-sm font-medium tabular-nums text-foreground">{value}</dd>
  </div>
);

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="font-medium tabular-nums text-foreground">{value}</dd>
  </div>
);

/**
 * Takes the amount of an offer on one item, next to what the item costs now and what the
 * offer leaves on the balance: the amount stays reserved while the offer is open.
 */
export const OfferDialog = ({
  open,
  onOpenChange,
  item,
  collectionName,
  listingCurrency,
  listedFor,
  floor,
  lastSale,
  currentOffer,
  busy,
  onSubmit,
}: OfferDialogProps) => {
  const balance = useSiteBalance(open);
  const [text, setText] = useState("");
  const [imageFailed, setImageFailed] = useState(false);

  // Each opening starts from an empty field
  useEffect(() => {
    if (open) setText("");
  }, [open]);

  const amount = Number(text);
  const hasAmount = amount > 0;
  // The reserve of the offer being replaced comes back before the new one is taken
  const available = balance.data !== undefined ? balance.data + (currentOffer ?? 0) : undefined;
  const short = hasAmount && available !== undefined && amount > available;
  const usd = hasAmount && listingCurrency?.symbol === SITE_CURRENCY ? amount * listingCurrency.usdPrice : undefined;

  const listedInEth = listedFor?.symbol === SITE_CURRENCY ? listedFor.value : undefined;
  const picks: { label: string; value: number }[] = [
    ...(floor?.symbol === SITE_CURRENCY && floor.value > 0 ? [{ label: "Floor", value: trim(floor.value) }] : []),
    ...(listedInEth
      ? [
          { label: "5% below price", value: trim(listedInEth * 0.95) },
          { label: "10% below price", value: trim(listedInEth * 0.9) },
        ]
      : []),
  ];

  const problem = short
    ? `Your balance is ${eth(available!)}: ${eth(amount - available!)} short of this offer.`
    : balance.isError
      ? "We couldn't load your balance. The offer will still be checked against it."
      : undefined;
  const advice =
    !problem && hasAmount && listedInEth !== undefined && amount >= listedInEth
      ? `The item is listed for ${eth(listedInEth)}: you can buy it right away for that.`
      : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (hasAmount && !short && !busy) onSubmit(amount);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="block max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overflow-x-hidden rounded-2xl border-border bg-card bg-none p-0 ring-0 backdrop-blur-none sm:max-w-[440px]">
        <DialogHeader className="space-y-0 px-5 pb-4 pr-16 pt-6 text-left sm:px-6 sm:pr-16">
          <DialogTitle className="font-display text-xl font-semibold leading-tight text-foreground">Make an offer</DialogTitle>
          <DialogDescription className="mt-1.5 text-sm text-muted-foreground">
            The owner can accept it at any time while it is open
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} noValidate className="px-5 pb-6 sm:px-6">
          <div className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5">
            {item.imageUrl && !imageFailed ? (
              <img
                src={item.imageUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="h-12 w-12 shrink-0 rounded-lg bg-muted object-cover"
              />
            ) : (
              <span aria-hidden="true" className="h-12 w-12 shrink-0 rounded-lg bg-muted" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground" title={item.name}>
                {item.name}
              </p>
              {collectionName && <p className="truncate text-xs text-muted-foreground">{collectionName}</p>}
            </div>
          </div>

          <dl className="mt-2 grid grid-cols-3 gap-2">
            <Fact label="Listed for" value={listedFor ? formatAmount(listedFor) : "Not listed"} />
            <Fact label="Floor" value={formatAmount(floor)} />
            <Fact label="Last sale" value={lastSale ? formatAmount(lastSale) : EMPTY} />
          </dl>

          <label htmlFor="offer-amount" className="mt-5 block text-sm font-medium text-foreground">
            Your offer
          </label>
          <div className="relative mt-2">
            <input
              id="offer-amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="0"
              disabled={busy}
              aria-invalid={short}
              aria-describedby="offer-amount-note"
              className="h-14 w-full rounded-xl border border-border bg-background pl-4 pr-28 font-display text-2xl font-semibold tabular-nums text-foreground placeholder:text-muted-foreground/60 focus-visible:border-primary/60 focus-visible:outline-none aria-[invalid=true]:border-red-400/70 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="pointer-events-none absolute right-4 top-1/2 flex -translate-y-1/2 flex-col items-end leading-tight">
              <span className="text-sm font-medium text-foreground">{SITE_CURRENCY}</span>
              {usd !== undefined && <span className="text-xs tabular-nums text-muted-foreground">≈ {formatUsd(usd)}</span>}
            </span>
          </div>

          {picks.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {picks.map((pick) => (
                <button
                  key={pick.label}
                  type="button"
                  disabled={busy}
                  onClick={() => setText(String(pick.value))}
                  className="h-8 rounded-full border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
                >
                  {pick.label}
                </button>
              ))}
            </div>
          )}

          <dl className="mt-4 divide-y divide-border border-y border-border">
            <Row label="Your balance" value={balance.data !== undefined ? eth(balance.data) : balance.isError ? EMPTY : "Loading"} />
            {currentOffer !== undefined && <Row label="Your current offer, replaced by this one" value={eth(currentOffer)} />}
            <Row label="Balance after" value={hasAmount && available !== undefined && !short ? eth(available - amount) : EMPTY} />
          </dl>

          <div id="offer-amount-note">
            {problem && (
              <p className="mt-3 flex items-start gap-2 text-sm text-red-400" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {problem}
              </p>
            )}
            {advice && <p className="mt-3 text-sm text-muted-foreground">{advice}</p>}
          </div>

          <div className="mt-5 flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
              className="h-12 rounded-full border-border bg-transparent px-6 hover:border-primary/50 hover:bg-transparent hover:text-primary"
            >
              Cancel
            </Button>
            <button
              type="submit"
              disabled={busy || !hasAmount || short}
              className="btn-brand inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold disabled:pointer-events-none disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? "Sending..." : hasAmount ? `Offer ${eth(amount)}` : "Enter an amount"}
            </button>
          </div>

          <p className="mt-3 text-center text-xs text-muted-foreground">
            The amount is reserved from your balance until the offer is accepted or you cancel it.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
};

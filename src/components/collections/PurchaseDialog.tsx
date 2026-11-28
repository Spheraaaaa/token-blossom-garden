import { AlertCircle, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatAmount, formatUsd } from "@/lib/collectionFormat";
import type { Amount, CollectionDetail } from "@/lib/opensea";
import { useSiteBalance } from "@/lib/trading";

export interface PurchaseLine {
  identifier: string;
  name: string;
  imageUrl?: string;
  price: Amount;
}

interface PurchaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What is about to be bought */
  lines: PurchaseLine[];
  collectionName?: string;
  listingCurrency: CollectionDetail["listingCurrency"];
  /** True while the purchase is being made */
  busy: boolean;
  onConfirm: () => void;
}

// The site's balance is in ETH, so that is what a purchase is paid in
const SITE_CURRENCY = "ETH";

const Row = ({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className={strong ? "font-display text-lg font-semibold tabular-nums text-foreground" : "font-medium tabular-nums text-foreground"}>
      {value}
      {hint && <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">{hint}</span>}
    </dd>
  </div>
);

/**
 * Asks before money moves: what is being bought, for how much, and what it leaves on the
 * balance. Paying is refused here already when the balance is short or a price is not in ETH.
 */
export const PurchaseDialog = ({
  open,
  onOpenChange,
  lines,
  collectionName,
  listingCurrency,
  busy,
  onConfirm,
}: PurchaseDialogProps) => {
  const balance = useSiteBalance(open);

  const foreign = lines.find((line) => line.price.symbol !== SITE_CURRENCY);
  const total = lines.reduce((sum, line) => sum + line.price.value, 0);
  const usd = listingCurrency?.symbol === SITE_CURRENCY ? total * listingCurrency.usdPrice : undefined;
  const short = balance.data !== undefined && balance.data < total;
  const eth = (value: number) => formatAmount({ value, symbol: SITE_CURRENCY });

  const problem = foreign
    ? `${foreign.name} is priced in ${foreign.price.symbol}. The site balance is in ${SITE_CURRENCY}, so it cannot be bought here.`
    : short
      ? `Your balance is ${eth(balance.data!)}: ${eth(total - balance.data!)} short of the total.`
      : balance.isError
        ? "We couldn't load your balance. The purchase will still be checked against it."
        : undefined;

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="block max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overflow-x-hidden rounded-2xl border-border bg-card bg-none p-0 ring-0 backdrop-blur-none sm:max-w-[440px]">
        <DialogHeader className="space-y-0 px-5 pb-4 pr-16 pt-6 text-left sm:px-6 sm:pr-16">
          <DialogTitle className="font-display text-xl font-semibold leading-tight text-foreground">
            {lines.length === 1 ? "Confirm purchase" : `Confirm purchase of ${lines.length} items`}
          </DialogTitle>
          <DialogDescription className="mt-1.5 text-sm text-muted-foreground">
            {collectionName ? `${collectionName}, paid from your PureNFT balance` : "Paid from your PureNFT balance"}
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 pb-6 sm:px-6">
          <ul className="max-h-60 divide-y divide-border/60 overflow-y-auto rounded-xl border border-border">
            {lines.map((line) => (
              <li key={line.identifier} className="flex items-center gap-3 px-3 py-2.5">
                {line.imageUrl ? (
                  <img src={line.imageUrl} alt="" referrerPolicy="no-referrer" className="h-12 w-12 shrink-0 rounded-lg bg-muted object-cover" />
                ) : (
                  <span aria-hidden="true" className="h-12 w-12 shrink-0 rounded-lg bg-muted" />
                )}
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground" title={line.name}>
                  {line.name}
                </span>
                <span className="shrink-0 text-sm tabular-nums text-foreground">{formatAmount(line.price)}</span>
              </li>
            ))}
          </ul>

          <dl className="mt-4 divide-y divide-border border-y border-border">
            <Row label="Total" value={eth(total)} hint={usd !== undefined ? `≈ ${formatUsd(usd)}` : undefined} strong />
            <Row label="Your balance" value={balance.data !== undefined ? eth(balance.data) : balance.isError ? "—" : "Loading"} />
            <Row label="Balance after" value={balance.data !== undefined && !short ? eth(balance.data - total) : "—"} />
          </dl>

          {problem && (
            <p className="mt-3 flex items-start gap-2 text-sm text-red-400" role="alert">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {problem}
            </p>
          )}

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
              type="button"
              disabled={busy || Boolean(foreign) || short || lines.length === 0}
              onClick={onConfirm}
              className="btn-brand inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold disabled:pointer-events-none disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? "Buying..." : `Pay ${eth(total)}`}
            </button>
          </div>

          <p className="mt-3 text-center text-xs text-muted-foreground">
            {lines.length === 1 ? "The item goes" : "The items go"} to your profile on PureNFT.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
};

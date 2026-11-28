import { useEffect, useRef, useState } from "react";
import { ShoppingCart, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { formatAmount, formatUsd } from "@/lib/collectionFormat";
import type { Amount, CollectionDetail } from "@/lib/opensea";

/** The most items one sweep can take */
export const SWEEP_LIMIT = 30;

/** A listed item with everything the cart shows about it */
export interface CartEntry {
  identifier: string;
  name: string;
  imageUrl?: string;
  price: Amount;
}

/** One item added by hand: the bar plays the "price added" animation for it */
export interface CartAddition {
  key: number;
  price: Amount;
}

interface CollectionBuyBarProps {
  /** Listed items with a known price, cheapest first: a sweep takes them from the top */
  candidates: CartEntry[];
  cart: CartEntry[];
  /** How many of the cheapest items the cart holds, when it holds exactly those */
  sweepCount: number;
  onSweep: (count: number) => void;
  onRemove: (identifier: string) => void;
  onClear: () => void;
  /** Asks to buy the given items: the cart, or the floor item when the cart is empty */
  onBuy: (entries: CartEntry[]) => void;
  lastAdded?: CartAddition;
  listingCurrency: CollectionDetail["listingCurrency"];
}

// Listings of one collection can be priced in different currencies: each gets its own sum
const sumBySymbol = (prices: Amount[]): Amount[] => {
  const totals = new Map<string, number>();
  for (const price of prices) totals.set(price.symbol, (totals.get(price.symbol) ?? 0) + price.value);
  return [...totals].map(([symbol, value]) => ({ symbol, value }));
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Follows `target`, running through the numbers in between instead of jumping */
const useCountTo = (target: number, durationMs = 450) => {
  const [value, setValue] = useState(target);
  const shown = useRef(target);

  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    if (prefersReducedMotion()) {
      shown.current = target;
      setValue(target);
      return;
    }

    const startedAt = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - (1 - progress) ** 3;
      shown.current = from + (target - from) * eased;
      setValue(shown.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return value;
};

const CartThumb = ({ entry }: { entry: CartEntry }) => {
  const [failed, setFailed] = useState(false);
  return entry.imageUrl && !failed ? (
    <img
      src={entry.imageUrl}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-10 w-10 shrink-0 rounded-lg bg-muted object-cover"
    />
  ) : (
    <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-lg bg-muted" />
  );
};

/**
 * The buying panel under a collection's items: a sweep control, the cart and the button
 * that buys what is in it with the site's demo balance (see lib/trading.ts). Collection
 * offers are not built yet, and that button says so.
 */
export const CollectionBuyBar = ({
  candidates,
  cart,
  sweepCount,
  onSweep,
  onRemove,
  onClear,
  onBuy,
  lastAdded,
  listingCurrency,
}: CollectionBuyBarProps) => {
  const { toast } = useToast();

  const max = Math.min(candidates.length, SWEEP_LIMIT);
  const canSweep = max > 0;
  const setSweep = (value: number) => onSweep(Math.max(0, Math.min(max, Math.round(value) || 0)));

  // With an empty cart the button offers the single cheapest item: the floor
  const hasCart = cart.length > 0;
  const priced = hasCart ? cart : candidates.slice(0, 1);
  const totals = sumBySymbol(priced.map((entry) => entry.price));
  const total = totals.length === 1 ? totals[0] : undefined;
  const shownTotal = useCountTo(total?.value ?? 0);
  const usd =
    total && listingCurrency && total.symbol === listingCurrency.symbol
      ? total.value * listingCurrency.usdPrice
      : undefined;

  // "+2.1 ETH" chips that rise from the button when an item is added by hand
  const [risers, setRisers] = useState<{ key: number; text: string }[]>([]);
  useEffect(() => {
    if (!lastAdded || prefersReducedMotion()) return;
    setRisers((current) => [...current.slice(-2), { key: lastAdded.key, text: `+${formatAmount(lastAdded.price)}` }]);
  }, [lastAdded]);

  const notConnected = (title: string) =>
    toast({ title, description: "This button is a preview of the interface. Nothing was placed and no balance changed." });

  // The page answers with a dialog that asks to confirm the payment
  const buy = () => onBuy(priced);

  return (
    // Sits above the site's footer bar, which is fixed to the bottom of the window
    <div className="sticky bottom-12 z-30 mt-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-popover p-3 shadow-xl shadow-black/40 md:flex-row md:items-center md:justify-between md:gap-6">
        <div className="flex min-w-0 items-center gap-3">
          <label htmlFor="sweep-count" className="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-foreground">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            Sweep
          </label>
          <input
            id="sweep-count"
            type="number"
            inputMode="numeric"
            min={0}
            max={max}
            step={1}
            value={sweepCount}
            disabled={!canSweep}
            onChange={(event) => setSweep(Number(event.target.value))}
            aria-describedby="sweep-hint"
            className="h-10 w-16 shrink-0 rounded-lg border border-border bg-background px-2 text-center text-base tabular-nums text-foreground focus-visible:border-primary/60 focus-visible:outline-none disabled:opacity-50 sm:text-sm"
          />
          <input
            type="range"
            min={0}
            max={Math.max(max, 1)}
            step={1}
            value={sweepCount}
            disabled={!canSweep}
            onChange={(event) => setSweep(Number(event.target.value))}
            aria-label="Number of items to sweep"
            className="h-2 min-w-0 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50 md:w-48 md:flex-none"
          />
          <p id="sweep-hint" className="hidden text-xs text-muted-foreground lg:block">
            {canSweep ? `Takes the cheapest items, up to ${max}` : "Available in the cheapest-first view without filters"}
          </p>
        </div>

        <div className="relative flex shrink-0 items-center gap-2">
          {hasCart ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-full border-border bg-transparent px-5 hover:border-primary/50 hover:bg-transparent hover:text-primary"
              onClick={onClear}
              aria-label="Cancel and empty the cart"
            >
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-10 flex-1 rounded-full border-border bg-transparent px-5 hover:border-primary/50 hover:bg-transparent hover:text-primary md:flex-none"
              onClick={() => notConnected("Collection offers aren't connected yet")}
            >
              Collection offer
            </Button>
          )}

          <div className="relative flex-1 md:flex-none">
            {risers.map((riser) => (
              <span
                key={riser.key}
                aria-hidden="true"
                onAnimationEnd={() => setRisers((current) => current.filter((other) => other.key !== riser.key))}
                className="pointer-events-none absolute -top-3 right-4 whitespace-nowrap rounded-full bg-primary px-2.5 py-1 text-xs font-semibold tabular-nums text-primary-foreground shadow-lg"
                style={{ animation: "cart-add 900ms ease-out forwards" }}
              >
                {riser.text}
              </span>
            ))}
            <button
              type="button"
              disabled={!hasCart && !canSweep}
              onClick={buy}
              className="btn-brand inline-flex h-10 w-full items-center justify-between gap-4 rounded-full px-5 text-sm font-semibold disabled:pointer-events-none disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
            >
              <span>{hasCart ? `Buy ${cart.length}` : "Buy floor"}</span>
              {priced.length > 0 && (
                <span
                  className="min-w-[4.5rem] text-right tabular-nums"
                  title={usd !== undefined ? `≈ ${formatUsd(usd)}` : undefined}
                >
                  {total
                    ? formatAmount({ value: shownTotal, symbol: total.symbol })
                    : totals.map((amount) => formatAmount(amount)).join(" + ")}
                </span>
              )}
            </button>
          </div>

          {hasCart && (
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`Cart, ${cart.length} ${cart.length === 1 ? "item" : "items"}`}
                  className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                >
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  {/* A new key restarts the animation each time the count changes */}
                  <span
                    key={cart.length}
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold tabular-nums text-primary-foreground"
                    style={{ animation: "cart-bump 300ms ease-out" }}
                  >
                    {cart.length}
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent side="top" align="end" sideOffset={12} className="w-80 max-w-[calc(100vw-2rem)] rounded-2xl border-border p-2">
                <h3 className="px-2 pb-1 pt-1.5 font-display text-base font-semibold text-foreground">Cart</h3>
                <ul className="max-h-72 overflow-y-auto">
                  {cart.map((entry) => (
                    <li key={entry.identifier} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-muted/50">
                      <CartThumb entry={entry} />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground" title={entry.name}>
                        {entry.name}
                      </span>
                      <span className="shrink-0 text-sm tabular-nums text-foreground">{formatAmount(entry.price)}</span>
                      <button
                        type="button"
                        onClick={() => onRemove(entry.identifier)}
                        aria-label={`Remove ${entry.name} from the cart`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-1 flex items-baseline justify-between gap-3 border-t border-border px-2 pb-1 pt-2.5 text-sm">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {totals.map((amount) => formatAmount(amount)).join(" + ")}
                    {usd !== undefined && <span className="ml-2 font-normal text-muted-foreground">≈ {formatUsd(usd)}</span>}
                  </span>
                </p>
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>
    </div>
  );
};

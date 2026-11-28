import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { FloorChange } from "@/components/collections/FloorChange";
import { Skeleton } from "@/components/ui/skeleton";
import type { MarketPulseRow } from "@/hooks/useOpenSeaCollections";
import { formatAmount } from "@/lib/collectionFormat";

// How long the tape takes to carry one collection past a fixed point
const SECONDS_PER_ITEM = 5;
const SKELETON_ITEMS = 8;

const Avatar = ({ url }: { url?: string }) => {
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <img
      src={url}
      alt=""
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-6 w-6 shrink-0 rounded-md bg-muted object-cover"
    />
  ) : (
    <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-md bg-muted" />
  );
};

interface TickerItemProps {
  row: MarketPulseRow;
  /** The second copy of the tape is there for the eye only */
  isCopy: boolean;
}

const TickerItem = ({ row, isCopy }: TickerItemProps) => (
  <li className="shrink-0 border-r border-border/60">
    <Link
      to={`/collections/${encodeURIComponent(row.collection.slug)}`}
      tabIndex={isCopy ? -1 : undefined}
      className="group flex items-center gap-3 whitespace-nowrap px-5 py-3 text-sm transition-colors hover:bg-muted/50"
    >
      <Avatar url={row.collection.imageUrl} />
      <span className="font-medium text-foreground transition-colors group-hover:text-primary">
        {row.collection.name}
      </span>
      <span className="tabular-nums text-muted-foreground">
        {row.stats ? formatAmount(row.stats.floor) : <Skeleton className="inline-block h-4 w-14 align-middle" />}
      </span>
      <span className="tabular-nums">
        {row.history ? (
          <FloorChange percent={row.history.changePercent} />
        ) : (
          <Skeleton className="inline-block h-4 w-9 align-middle" />
        )}
      </span>
    </Link>
  </li>
);

interface MarketTickerProps {
  rows: MarketPulseRow[];
  isPending: boolean;
}

/**
 * A tape of the day's top collections with their floor prices, sliding past like the
 * ticker of a trading floor. Pointing at it, or tabbing into it, stops it.
 */
export const MarketTicker = ({ rows, isPending }: MarketTickerProps) => {
  if (!isPending && rows.length === 0) return null;

  return (
    <div className="relative border-y border-border/70 bg-card/50">
      <p className="absolute inset-y-0 left-0 z-10 hidden items-center border-r border-border/70 bg-background px-5 text-xs font-medium uppercase tracking-wider text-muted-foreground sm:flex">
        Floor · 24h
      </p>

      {isPending ? (
        <div className="flex gap-8 overflow-hidden px-5 py-3 sm:pl-36" aria-hidden="true">
          {Array.from({ length: SKELETON_ITEMS }, (_, index) => (
            <Skeleton key={index} className="h-6 w-44 shrink-0" />
          ))}
        </div>
      ) : (
        <div className="ticker overflow-hidden sm:pl-28">
          <div
            className="ticker-track flex w-max"
            style={{ "--ticker-duration": `${rows.length * SECONDS_PER_ITEM}s` } as CSSProperties}
          >
            <ul className="flex" aria-label="Floor prices of today's top collections by volume">
              {rows.map((row) => (
                <TickerItem key={row.collection.slug} row={row} isCopy={false} />
              ))}
            </ul>
            <ul className="ticker-copy flex" aria-hidden="true">
              {rows.map((row) => (
                <TickerItem key={row.collection.slug} row={row} isCopy />
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

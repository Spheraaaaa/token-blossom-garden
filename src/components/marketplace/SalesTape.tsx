import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { itemPath, type FeedSale } from "@/hooks/useMarketFeed";
import { formatAmount, timeAgo } from "@/lib/collectionFormat";

// How long the tape takes to carry one sale past a fixed point
const SECONDS_PER_SALE = 6;
// A tape of two or three sales would show its own repeat on a wide screen
const FEWEST_SALES = 6;

const Thumbnail = ({ url }: { url?: string }) => {
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <img
      src={url}
      alt=""
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-7 w-7 shrink-0 rounded-md bg-muted object-cover"
    />
  ) : (
    <span aria-hidden="true" className="h-7 w-7 shrink-0 rounded-md bg-muted" />
  );
};

interface TapeItemProps {
  sale: FeedSale;
  /** The second copy of the tape is there for the eye only */
  isCopy: boolean;
}

const TapeItem = ({ sale, isCopy }: TapeItemProps) => (
  <li className="shrink-0 border-r border-border/60">
    <Link
      to={itemPath({ slug: sale.slug, identifier: sale.item.identifier })}
      tabIndex={isCopy ? -1 : undefined}
      className="group flex items-center gap-3 whitespace-nowrap px-5 py-3 text-sm transition-colors hover:bg-muted/50"
    >
      <Thumbnail url={sale.item.imageUrl} />
      <span className="font-medium text-foreground transition-colors group-hover:text-primary">{sale.item.name}</span>
      <span className="tabular-nums text-foreground">{formatAmount(sale.price)}</span>
      <span className="tabular-nums text-muted-foreground">{timeAgo(sale.timestamp)}</span>
    </Link>
  </li>
);

/**
 * The latest sales in the feed's collections, sliding past like the tape of a trading
 * floor. Pointing at it, or tabbing into it, stops it.
 */
export const SalesTape = ({ sales }: { sales: FeedSale[] }) => {
  if (sales.length < FEWEST_SALES) return null;

  return (
    <div className="relative border-y border-border/70 bg-card/50">
      <p className="absolute inset-y-0 left-0 z-10 hidden items-center border-r border-border/70 bg-background px-5 text-xs font-medium uppercase tracking-wider text-muted-foreground sm:flex">
        Just sold
      </p>

      <div className="ticker overflow-hidden sm:pl-28">
        <div
          className="ticker-track flex w-max"
          style={{ "--ticker-duration": `${sales.length * SECONDS_PER_SALE}s` } as CSSProperties}
        >
          <ul className="flex" aria-label="Latest sales in these collections">
            {sales.map((sale) => (
              <TapeItem key={sale.id} sale={sale} isCopy={false} />
            ))}
          </ul>
          <ul className="ticker-copy flex" aria-hidden="true">
            {sales.map((sale) => (
              <TapeItem key={sale.id} sale={sale} isCopy />
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

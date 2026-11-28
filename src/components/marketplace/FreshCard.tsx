import { useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark } from "lucide-react";
import { itemPath, toUsd, type FeedItem } from "@/hooks/useMarketFeed";
import { formatAmount, formatUsd, timeAgo } from "@/lib/collectionFormat";
import { cn } from "@/lib/utils";

interface FreshCardProps {
  item: FeedItem;
  /** Dollar price of one ETH */
  ethUsd?: number;
  saved?: boolean;
  /** Without it the card has no shortlist button */
  onToggleSave?: (item: FeedItem) => void;
}

/**
 * One NFT as it was put up for sale: its picture, how long ago it was listed, the
 * collection it belongs to and the price it was listed at. The card leads to the item's page.
 */
export const FreshCard = ({ item, ethUsd, saved = false, onToggleSave }: FreshCardProps) => {
  const [imageFailed, setImageFailed] = useState(false);

  // "Pudgy Penguin #5026" under "Pudgy Penguins" says the same thing twice
  const shortName = item.name.endsWith(`#${item.identifier}`) ? `#${item.identifier}` : item.name;
  const usd = toUsd(item.price, ethUsd);

  return (
    <div
      className={cn(
        "group relative rounded-xl border bg-card transition-colors duration-200",
        saved ? "border-primary/50" : "border-border hover:border-primary/40",
      )}
    >
      <Link to={itemPath(item)} className="block rounded-xl p-2">
        <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
          {item.imageUrl && !imageFailed ? (
            <img
              src={item.imageUrl}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">No image</span>
          )}
          <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 text-[11px] leading-5 tabular-nums text-white">
            <span className="sr-only">Listed </span>
            {timeAgo(item.listedAt)}
          </span>
        </div>

        <div className="px-1 pb-1 pt-2.5">
          <p className="truncate text-xs text-muted-foreground">{item.collectionName}</p>
          <p className="mt-0.5 truncate text-sm font-medium text-foreground" title={item.name}>
            {shortName}
          </p>
          <p className="mt-1.5 flex items-baseline gap-1.5">
            <span className="shrink-0 font-display text-base font-semibold tabular-nums text-foreground">
              {formatAmount(item.price)}
            </span>
            {usd !== undefined && (
              <span className="truncate text-xs tabular-nums text-muted-foreground">≈ {formatUsd(usd)}</span>
            )}
          </p>
        </div>
      </Link>

      {/* Laid over the picture, outside the link: a button cannot sit inside a link */}
      {onToggleSave && (
        <div className="pointer-events-none absolute inset-x-2 top-2 aspect-square">
          <button
            type="button"
            aria-pressed={saved}
            aria-label={saved ? `Remove ${item.name} from the shortlist` : `Add ${item.name} to the shortlist`}
            title={saved ? "Remove from shortlist" : "Add to shortlist"}
            onClick={() => onToggleSave(item)}
            className={cn(
              "pointer-events-auto absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full shadow-md shadow-black/40 transition-[opacity,background-color,color] duration-200",
              saved
                ? "bg-primary text-primary-foreground"
                : "bg-black/70 text-white opacity-0 hover:bg-primary hover:text-primary-foreground group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 [@media(hover:none)]:opacity-100",
            )}
          >
            <Bookmark className={cn("h-4 w-4", saved && "fill-current")} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};

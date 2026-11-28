import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useItemEvents } from "@/hooks/useOpenSeaCollections";
import { formatAmount, timeAgo } from "@/lib/collectionFormat";
import type { ItemEvent } from "@/lib/opensea";
import { PURE_EVENT_LABELS, useCollectionHoldings, usePureActivity, type PureEvent } from "@/lib/trading";

/** A row of the history; `pureKind` is set on what happened on PureNFT itself */
type SourcedEvent = ItemEvent & { pureKind?: PureEvent["kind"] };

const HEADER_CELL = "px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground";
const BODY_CELL = "px-4 py-3";
const SKELETON_ROWS = 6;

// Events after which an item is, or is no longer, up for sale
const LISTING_STATE_KINDS = new Set<PureEvent["kind"]>(["purchase", "sale", "listing", "unlisting"]);

const NOTICE = "rounded-2xl border border-border bg-card px-6 py-12 text-center text-muted-foreground";

/** Listings, offers, sales and transfers of one item, newest first: the market's and PureNFT's own */
export const ItemActivity = ({
  slug,
  contractAddress,
  identifier,
}: {
  slug: string;
  contractAddress?: string;
  identifier: string;
}) => {
  // What happened to the item on PureNFT itself: trades between the site's accounts
  const pure = usePureActivity(slug, identifier);
  const holding = useCollectionHoldings(slug).data?.get(identifier);

  const { data, isPending, isError, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage, refetch } =
    useItemEvents(contractAddress, identifier);

  const events = useMemo(() => {
    const seen = new Set<string>();
    const unique: SourcedEvent[] = [];
    for (const page of data?.pages ?? []) {
      for (const event of page.events) {
        if (seen.has(event.id)) continue;
        seen.add(event.id);
        unique.push(event);
      }
    }
    // Both histories in one list, newest first. PureNFT's rows keep a mark of where they
    // are from: they are trades between the site's accounts, not events on the market or
    // the blockchain
    const own: SourcedEvent[] = (pure.data ?? []).map((event) => ({
      id: `purenft:${event.id}`,
      label: PURE_EVENT_LABELS[event.kind],
      price: event.amount ? { value: event.amount, symbol: "ETH" } : undefined,
      timestamp: event.timestamp,
      pureKind: event.kind,
    }));
    return [...own, ...unique].sort((a, b) => b.timestamp - a.timestamp);
  }, [data, pure.data]);

  // The listing the item stands at right now: it is for sale on PureNFT, and putting it
  // up was the last thing that changed its ownership or its listing there
  const lastChange = events.find((event) => event.pureKind && LISTING_STATE_KINDS.has(event.pureKind));
  const activeListingId = holding?.forSale && lastChange?.pureKind === "listing" ? lastChange.id : undefined;

  if (isError && events.length === 0) {
    return (
      <div className={NOTICE}>
        <p>We couldn't load this item's history.</p>
        <Button variant="outline" className="mt-5 rounded-full border-border px-6" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (!isPending && events.length === 0) {
    return <div className={NOTICE}>No market activity is recorded for this item.</div>;
  }

  return (
    <div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full border-collapse text-sm" aria-busy={isPending}>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={`${HEADER_CELL} text-left`}>Event</th>
              <th scope="col" className={`${HEADER_CELL} text-right`}>Price</th>
              <th scope="col" className={`${HEADER_CELL} text-right`}>Time</th>
            </tr>
          </thead>
          <tbody>
            {isPending
              ? Array.from({ length: SKELETON_ROWS }, (_, index) => (
                  <tr key={index} className="border-b border-border/50 last:border-0">
                    <td className={BODY_CELL}><Skeleton className="h-4 w-16" /></td>
                    <td className={BODY_CELL}><Skeleton className="ml-auto h-4 w-16" /></td>
                    <td className={BODY_CELL}><Skeleton className="ml-auto h-4 w-16" /></td>
                  </tr>
                ))
              : events.map((event) => (
                  <tr key={event.id} className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/40">
                    <th scope="row" className={`${BODY_CELL} whitespace-nowrap text-left font-medium text-foreground`}>
                      {event.label}
                      {event.pureKind && (
                        <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">PureNFT</span>
                      )}
                      {event.id === activeListingId && (
                        <span className="ml-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          Active now
                        </span>
                      )}
                    </th>
                    <td className={`${BODY_CELL} whitespace-nowrap text-right tabular-nums text-foreground`}>
                      {/* A listing can be repriced without a new row: the active one shows today's price */}
                      {event.id === activeListingId && holding
                        ? formatAmount({ value: holding.price, symbol: "ETH" })
                        : formatAmount(event.price)}
                    </td>
                    <td className={`${BODY_CELL} whitespace-nowrap text-right text-muted-foreground`}>
                      {timeAgo(event.timestamp)}
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>

      {hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            className="rounded-full border-border px-6"
            disabled={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {isFetchingNextPage ? "Loading..." : isFetchNextPageError ? "Couldn't load more — try again" : "Load more"}
          </Button>
        </div>
      )}
    </div>
  );
};

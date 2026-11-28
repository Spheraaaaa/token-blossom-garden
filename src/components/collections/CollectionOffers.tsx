import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OFFER_LEVELS_SHOWN, useOfferLevels } from "@/hooks/useOpenSeaCollections";
import { formatAmount, formatCount, formatUsd } from "@/lib/collectionFormat";

const HEADER_CELL = "px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground";
const BODY_CELL = "px-4 py-3";
const SKELETON_ROWS = 8;

/** Collection offers on OpenSea, grouped by price */
export const CollectionOffers = ({ slug }: { slug: string }) => {
  const { data: levels, isPending, isError, refetch } = useOfferLevels(slug);

  if (isError) {
    return (
      <div className="rounded-2xl border border-border bg-card px-6 py-14 text-center text-muted-foreground">
        <p>We couldn't load this collection's offers.</p>
        <Button variant="outline" className="mt-5 rounded-full border-border px-6" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (!isPending && levels.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card px-6 py-14 text-center text-muted-foreground">
        There are no collection offers on the market right now.
      </div>
    );
  }

  return (
    <div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full border-collapse text-sm" aria-busy={isPending}>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={`${HEADER_CELL} text-left`}>Offer price</th>
              <th scope="col" className={`${HEADER_CELL} text-right`}>In USD</th>
              <th scope="col" className={`${HEADER_CELL} text-right`}>Offers</th>
            </tr>
          </thead>
          <tbody>
            {isPending
              ? Array.from({ length: SKELETON_ROWS }, (_, index) => (
                  <tr key={index} className="border-b border-border/50 last:border-0">
                    <td className={BODY_CELL}><Skeleton className="h-4 w-24" /></td>
                    <td className={BODY_CELL}><Skeleton className="ml-auto h-4 w-16" /></td>
                    <td className={BODY_CELL}><Skeleton className="ml-auto h-4 w-8" /></td>
                  </tr>
                ))
              : levels.map((level, index) => (
                  <tr
                    key={`${level.price.value}:${index}`}
                    className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/40"
                  >
                    <th scope="row" className={`${BODY_CELL} text-left font-medium tabular-nums text-foreground`}>
                      {formatAmount(level.price)}
                    </th>
                    <td className={`${BODY_CELL} text-right tabular-nums text-muted-foreground`}>
                      {formatUsd(level.usdPrice)}
                    </td>
                    <td className={`${BODY_CELL} text-right tabular-nums`}>{formatCount(level.offers)}</td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>

      {!isPending && levels.length === OFFER_LEVELS_SHOWN && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          The {OFFER_LEVELS_SHOWN} highest price levels are shown.
        </p>
      )}
    </div>
  );
};

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCollectionSales } from "@/hooks/useOpenSeaCollections";
import { formatAmount, timeAgo } from "@/lib/collectionFormat";
import type { CollectionItem, CollectionSale } from "@/lib/opensea";
import { usePureActivity } from "@/lib/trading";

type SourcedSale = CollectionSale & { onPureNft?: boolean };

const HEADER_CELL = "px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground";
const BODY_CELL = "px-4 py-3";
const NOTICE = "rounded-2xl border border-border bg-card px-6 py-14 text-center text-muted-foreground";
const SKELETON_ROWS = 8;

const ItemCell = ({ slug, item }: { slug: string; item: CollectionItem }) => {
  const [imageFailed, setImageFailed] = useState(false);

  const content = (
    <>
      {item.imageUrl && !imageFailed ? (
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="h-10 w-10 shrink-0 rounded-lg bg-muted object-cover"
        />
      ) : (
        <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-lg bg-muted" />
      )}
      <span className="truncate font-medium text-foreground" title={item.name}>
        {item.name}
      </span>
    </>
  );

  return (
    <Link
      to={`/collections/${encodeURIComponent(slug)}/${encodeURIComponent(item.identifier)}`}
      className="flex min-w-0 items-center gap-3 hover:underline"
    >
      {content}
    </Link>
  );
};

/** Recent sales of the collection's items: the market's, and those made on PureNFT itself */
export const CollectionActivity = ({ slug }: { slug: string }) => {
  const { data, isPending, isError, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage, refetch } =
    useCollectionSales(slug);
  const pure = usePureActivity(slug);

  const sales = useMemo(() => {
    const seen = new Set<string>();
    const unique: SourcedSale[] = [];
    for (const page of data?.pages ?? []) {
      for (const sale of page.sales) {
        if (seen.has(sale.id)) continue;
        seen.add(sale.id);
        unique.push(sale);
      }
    }
    // Sales made on PureNFT itself join the list with a mark of where they are from: they
    // are trades between the site's accounts, not sales on the market or the blockchain
    const own: SourcedSale[] = (pure.data ?? [])
      .filter((event) => event.kind === "purchase" || event.kind === "sale")
      .map((event) => ({
        id: `purenft:${event.id}`,
        item: { identifier: event.tokenId, name: event.itemName ?? `#${event.tokenId}`, imageUrl: event.itemImage },
        price: event.amount ? { value: event.amount, symbol: "ETH" } : undefined,
        timestamp: event.timestamp,
        onPureNft: true,
      }));
    return [...own, ...unique].sort((a, b) => b.timestamp - a.timestamp);
  }, [data, pure.data]);

  if (isError && sales.length === 0) {
    return (
      <div className={NOTICE}>
        <p>We couldn't load this collection's sales.</p>
        <Button variant="outline" className="mt-5 rounded-full border-border px-6" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (!isPending && sales.length === 0) {
    return <div className={NOTICE}>No sales of this collection are recorded on the market yet.</div>;
  }

  return (
    <div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full border-collapse text-sm" aria-busy={isPending}>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={`${HEADER_CELL} text-left`}>Item sold</th>
              <th scope="col" className={`${HEADER_CELL} text-right`}>Price</th>
              <th scope="col" className={`${HEADER_CELL} text-right`}>Time</th>
            </tr>
          </thead>
          <tbody>
            {isPending
              ? Array.from({ length: SKELETON_ROWS }, (_, index) => (
                  <tr key={index} className="border-b border-border/50 last:border-0">
                    <td className={BODY_CELL}>
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
                        <Skeleton className="h-4 w-16" />
                      </div>
                    </td>
                    <td className={BODY_CELL}><Skeleton className="ml-auto h-4 w-16" /></td>
                    <td className={BODY_CELL}><Skeleton className="ml-auto h-4 w-16" /></td>
                  </tr>
                ))
              : sales.map((sale) => (
                  <tr
                    key={sale.id}
                    className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/40"
                  >
                    <th scope="row" className={`${BODY_CELL} max-w-[10rem] text-left font-normal sm:max-w-xs`}>
                      <ItemCell slug={slug} item={sale.item} />
                    </th>
                    <td className={`${BODY_CELL} whitespace-nowrap text-right font-medium tabular-nums text-foreground`}>
                      {sale.onPureNft && (
                        <span className="mr-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">PureNFT</span>
                      )}
                      {formatAmount(sale.price)}
                    </td>
                    <td className={`${BODY_CELL} whitespace-nowrap text-right text-muted-foreground`}>
                      {timeAgo(sale.timestamp)}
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

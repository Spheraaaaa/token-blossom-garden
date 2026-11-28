import { useState } from "react";
import { BadgeCheck } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TokenIcon } from "@/components/icons/TokenIcon";
import {
  useCollectionDetail,
  useCollectionPreviewItems,
  useCollectionStats,
  useOfferLevels,
} from "@/hooks/useOpenSeaCollections";
import { EMPTY, formatAmount, formatCount } from "@/lib/collectionFormat";
import type { CollectionSummary } from "@/lib/opensea";

const PICTURES = 4;

const Picture = ({ url }: { url?: string }) => {
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <img
      src={url}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="aspect-square w-full rounded-lg bg-muted object-cover"
    />
  ) : (
    <div className="aspect-square w-full rounded-lg bg-muted" />
  );
};

const Figure = ({ label, loading, children }: { label: string; loading: boolean; children: string }) => (
  <div className="min-w-0">
    <dt className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
    <dd className="mt-1 truncate text-sm font-semibold tabular-nums text-foreground">
      {loading ? <Skeleton className="h-5 w-14" /> : children}
    </dd>
  </div>
);

/**
 * A glance at one collection: a few of its items and its main numbers. The floor and
 * volume are the ones the table row already loaded; the rest is asked for only when the
 * card opens.
 */
export const CollectionPreviewCard = ({ collection }: { collection: CollectionSummary }) => {
  const { slug } = collection;
  const detail = useCollectionDetail(slug);
  const stats = useCollectionStats(slug);
  const offers = useOfferLevels(slug);
  const items = useCollectionPreviewItems(slug);
  // The card stays mounted while the pointer moves from row to row, so the failure is
  // remembered by address, not as a flag that would carry over to the next collection
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string>();
  const avatarFailed = failedAvatarUrl === collection.imageUrl;

  const topOffer = offers.data?.[0];

  return (
    <div className="w-96 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-border bg-popover p-3 shadow-2xl shadow-black/60 animate-in fade-in-0 zoom-in-95 duration-150">
      <div className="flex items-center gap-2">
        {collection.imageUrl && !avatarFailed ? (
          <img
            src={collection.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setFailedAvatarUrl(collection.imageUrl)}
            className="h-6 w-6 shrink-0 rounded-md bg-muted object-cover"
          />
        ) : (
          <span className="h-6 w-6 shrink-0 rounded-md bg-muted" />
        )}
        <span className="truncate text-sm font-semibold text-foreground">{collection.name}</span>
        {detail.data?.isVerified && <BadgeCheck className="h-4 w-4 shrink-0 text-primary" />}
        <TokenIcon token="eth" className="ml-auto h-4 w-4" />
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {items.isPending
          ? Array.from({ length: PICTURES }, (_, index) => <Skeleton key={index} className="aspect-square w-full rounded-lg" />)
          : Array.from({ length: PICTURES }, (_, index) => (
              // The key carries the collection, so a picture that failed in one does not stay broken in the next
              <Picture key={`${slug}:${index}`} url={items.data?.[index]?.imageUrl} />
            ))}
      </div>

      <dl className="mt-3 grid grid-cols-4 gap-2">
        <Figure label="Floor price" loading={stats.isPending}>
          {formatAmount(stats.data?.floor)}
        </Figure>
        <Figure label="24h volume" loading={stats.isPending}>
          {formatAmount(stats.data?.volume.one_day)}
        </Figure>
        <Figure label="Top offer" loading={offers.isPending}>
          {topOffer ? formatAmount(topOffer.price) : EMPTY}
        </Figure>
        <Figure label="Items" loading={detail.isPending}>
          {formatCount(detail.data?.totalSupply)}
        </Figure>
      </dl>
    </div>
  );
};

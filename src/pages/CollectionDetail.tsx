import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { ArrowUpRight, BadgeCheck, Check, Copy, Share2 } from "lucide-react";
import { BackLink } from "@/components/collections/BackLink";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TokenIcon } from "@/components/icons/TokenIcon";
import { CollectionActivity } from "@/components/collections/CollectionActivity";
import { CollectionItems } from "@/components/collections/CollectionItems";
import { CollectionOffers } from "@/components/collections/CollectionOffers";
import { useCopy } from "@/hooks/useCopy";
import { toast } from "@/hooks/use-toast";
import {
  useCollectionDetail,
  useCollectionStats,
  useFloorHistory,
  useOfferLevels,
} from "@/hooks/useOpenSeaCollections";
import { EMPTY, formatAmount, formatCount, roundPercent, shortenAddress } from "@/lib/collectionFormat";
import { OpenSeaApiError } from "@/lib/opensea";
import { cn } from "@/lib/utils";

// On phones the site makes every button at least 42px tall; links take the same height to match
const CHIP =
  "inline-flex h-[42px] items-center gap-1.5 rounded-full border border-border px-3 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground md:h-8";

const Stat = ({ label, loading, children }: { label: string; loading: boolean; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="whitespace-nowrap text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-1 flex items-baseline gap-1.5 whitespace-nowrap font-display text-lg font-semibold tabular-nums text-foreground">
      {loading ? <Skeleton className="h-6 w-16" /> : children}
    </dd>
  </div>
);

const FloorChange = ({ percent }: { percent?: number }) => {
  if (percent === undefined) return null;
  const rounded = roundPercent(percent);
  if (rounded === 0) return null;

  const isUp = rounded > 0;
  return (
    <span className={cn("font-sans text-xs font-medium", isUp ? "text-emerald-400" : "text-rose-400")}>
      <span className="sr-only">{isUp ? "up" : "down"} </span>
      <span aria-hidden="true">{isUp ? "+" : "−"}</span>
      {Math.abs(rounded)}%
    </span>
  );
};

const TAB_TRIGGER =
  "-mb-px rounded-none border-b-2 border-transparent px-0 pb-3 pt-0 text-sm font-medium text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none sm:px-0 sm:text-sm";

const Shell = ({ children }: { children: ReactNode }) => (
  <div className="relative min-h-screen bg-background">
    <div className="container relative mx-auto px-4 pb-16 pt-24 sm:px-6 md:pt-28">
      <BackLink to="/collections">Collections</BackLink>
      {children}
    </div>
  </div>
);

const CollectionDetail = () => {
  const { slug = "" } = useParams();

  const detail = useCollectionDetail(slug);
  const stats = useCollectionStats(slug);
  const floorHistory = useFloorHistory(slug, "one_day");
  const offers = useOfferLevels(slug);

  const address = useCopy();
  const share = useCopy();
  const [avatarFailed, setAvatarFailed] = useState(false);

  const collection = detail.data;
  const name = collection?.name;

  useEffect(() => {
    document.title = name ? `${name} — PureNFT` : "PureNFT - Collections";
    return () => {
      document.title = "PureNFT";
    };
  }, [name]);

  if (detail.isError) {
    const notFound = detail.error instanceof OpenSeaApiError && detail.error.status === 404;
    return (
      <Shell>
        <div role="alert" className="mt-8 rounded-2xl border border-border bg-card px-6 py-14 text-center">
          <h1 className="font-display text-xl font-semibold text-foreground">
            {notFound ? "Collection not found" : "This collection is unavailable right now"}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
            {notFound
              ? "There is no collection at this address."
              : "We couldn't load it. Please try again in a moment."}
          </p>
          {!notFound && (
            <Button variant="outline" className="mt-6 rounded-full border-border px-6" onClick={() => detail.refetch()}>
              Try again
            </Button>
          )}
        </div>
      </Shell>
    );
  }

  const topOffer = offers.data?.[0];

  // The button's own "Link copied" lasts a moment; the toast is there for whoever looked away
  const shareLink = async () => {
    if (await share.copy(window.location.href)) {
      toast({ title: "Link copied", description: "The link to this collection is in your clipboard.", variant: "success" });
    }
  };

  return (
    <Shell>
      <div className="mt-5 flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
        {/* Identity: the picture sits beside the name; on wide screens also beside the links under it */}
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
          <div className="md:row-span-2">
            {!collection ? (
              <Skeleton className="h-14 w-14 rounded-2xl" />
            ) : collection.imageUrl && !avatarFailed ? (
              <img
                src={collection.imageUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-14 w-14 rounded-2xl bg-muted object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted font-display text-xl font-semibold uppercase text-muted-foreground"
              >
                {collection.name.charAt(0)}
              </span>
            )}
          </div>

          {!collection ? (
            <>
              <Skeleton className="h-8 w-56 max-w-full" />
              <Skeleton className="col-span-2 h-8 w-72 max-w-full md:col-span-1 md:col-start-2" />
            </>
          ) : (
            <>
              <h1 className="flex min-w-0 items-center gap-2 font-display text-2xl font-bold text-foreground md:text-3xl">
                <span className="truncate">{collection.name}</span>
                {collection.isVerified && (
                  <BadgeCheck className="h-5 w-5 shrink-0 text-primary" aria-label="Verified on its home marketplace" />
                )}
              </h1>

              <div className="col-span-2 flex flex-wrap items-center gap-2 md:col-span-1 md:col-start-2">
                {collection.contractAddress && (
                  <button
                    type="button"
                    onClick={() => address.copy(collection.contractAddress!)}
                    aria-label={`Copy contract address ${collection.contractAddress}`}
                    className={cn(CHIP, "font-mono text-xs")}
                  >
                    <TokenIcon token="eth" className="h-4 w-4" />
                    {shortenAddress(collection.contractAddress)}
                    {address.copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}

                {collection.links.map((link) => (
                  <a key={link.label} href={link.url} target="_blank" rel="noopener noreferrer" className={CHIP}>
                    {link.label}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ))}

                <button type="button" onClick={shareLink} className={CHIP}>
                  {share.copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {share.copied ? "Link copied" : "Share"}
                </button>
                <span className="sr-only" role="status">
                  {address.copied ? "Contract address copied" : share.copied ? "Link copied" : ""}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Numbers */}
        <dl className="grid shrink-0 grid-cols-3 gap-x-8 gap-y-5 sm:flex sm:flex-wrap xl:justify-end">
          <Stat label="Floor price" loading={stats.isPending}>
            {formatAmount(stats.data?.floor)}
            <FloorChange percent={floorHistory.data?.changePercent} />
          </Stat>
          <Stat label="Top offer" loading={offers.isPending}>
            {topOffer ? formatAmount(topOffer.price) : EMPTY}
          </Stat>
          <Stat label="24h vol" loading={stats.isPending}>
            {formatAmount(stats.data?.volume.one_day)}
          </Stat>
          <Stat label="All vol" loading={stats.isPending}>
            {formatAmount(stats.data?.totalVolume)}
          </Stat>
          <Stat label="Supply" loading={detail.isPending}>
            {formatCount(collection?.totalSupply)}
          </Stat>
          <Stat label="Owners" loading={stats.isPending}>
            {formatCount(stats.data?.owners)}
          </Stat>
        </dl>
      </div>

      <Tabs defaultValue="items" className="mt-8">
        <TabsList className="h-auto min-h-0 w-full justify-start gap-6 rounded-none border-b border-border bg-transparent p-0">
          <TabsTrigger value="items" className={TAB_TRIGGER}>Items</TabsTrigger>
          <TabsTrigger value="offers" className={TAB_TRIGGER}>Offers</TabsTrigger>
          <TabsTrigger value="activity" className={TAB_TRIGGER}>Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="items" className="mt-5">
          {collection ? (
            // A new key per collection: filters and the cart of one must not carry into another
            <CollectionItems key={collection.slug} collection={collection} />
          ) : (
            <Skeleton className="h-10 w-full rounded-full" />
          )}
        </TabsContent>
        <TabsContent value="offers" className="mt-5">
          <CollectionOffers slug={slug} />
        </TabsContent>
        <TabsContent value="activity" className="mt-5">
          <CollectionActivity slug={slug} />
        </TabsContent>
      </Tabs>
    </Shell>
  );
};

export default CollectionDetail;

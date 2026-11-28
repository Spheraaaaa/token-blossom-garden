import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useIsFetching, useQueryClient, type Query } from "@tanstack/react-query";
import { ArrowUpRight, BadgeCheck, Check, ChevronDown, Copy, RefreshCw, Share2 } from "lucide-react";
import { BackLink } from "@/components/collections/BackLink";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TokenIcon } from "@/components/icons/TokenIcon";
import { ItemActivity } from "@/components/collections/ItemActivity";
import { ItemTrade } from "@/components/collections/ItemTrade";
import { useCopy } from "@/hooks/useCopy";
import { useToast } from "@/hooks/use-toast";
import {
  useCollectionDetail,
  useCollectionStats,
  useCollectionTraits,
  useItemDetail,
  useItemLastSale,
  useItemListing,
} from "@/hooks/useOpenSeaCollections";
import { EMPTY, formatCount, formatShare, shortenAddress } from "@/lib/collectionFormat";
import { OpenSeaApiError } from "@/lib/opensea";
import { cn } from "@/lib/utils";

const TAB_TRIGGER =
  "-mb-px rounded-none border-b-2 border-transparent px-0 pb-3 pt-0 text-sm font-medium text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none sm:px-0 sm:text-sm";

const ICON_BUTTON =
  "flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

/** A titled box whose content can be folded away */
const Panel = ({ title, count, children }: { title: string; count?: number; children: ReactNode }) => {
  const [open, setOpen] = useState(true);
  const bodyId = useId();

  return (
    <section className="rounded-2xl border border-border bg-card">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
        >
          <span className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
            {title}
            {count !== undefined && (
              <span className="rounded bg-muted px-1.5 py-0.5 font-sans text-xs font-medium tabular-nums text-muted-foreground">
                {count}
              </span>
            )}
          </span>
          <ChevronDown
            className={cn("h-5 w-5 text-muted-foreground transition-transform duration-200", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </h2>
      {open && (
        <div id={bodyId} className="px-5 pb-5">
          {children}
        </div>
      )}
    </section>
  );
};

const CopyButton = ({ value, label }: { value: string; label: string }) => {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={() => copy(value)}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
};

const DetailRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-h-9 items-center justify-between gap-4">
    <dt className="text-sm text-muted-foreground">{label}</dt>
    <dd className="flex min-w-0 items-center gap-1 text-sm font-medium text-foreground">{children}</dd>
  </div>
);

const Shell = ({ slug, collectionName, children }: { slug: string; collectionName?: string; children: ReactNode }) => (
  <div className="relative min-h-screen bg-background">
    <div className="container relative mx-auto px-4 pb-16 pt-24 sm:px-6 md:pt-28">
      <BackLink to={`/collections/${encodeURIComponent(slug)}`}>{collectionName ?? "Collection"}</BackLink>
      {children}
    </div>
  </div>
);

const Unavailable = ({ title, text, onRetry }: { title: string; text: string; onRetry?: () => void }) => (
  <div role="alert" className="mt-8 rounded-2xl border border-border bg-card px-6 py-14 text-center">
    <h1 className="font-display text-xl font-semibold text-foreground">{title}</h1>
    <p className="mx-auto mt-2 max-w-xl text-muted-foreground">{text}</p>
    {onRetry && (
      <Button variant="outline" className="mt-6 rounded-full border-border px-6" onClick={onRetry}>
        Try again
      </Button>
    )}
  </div>
);

const CollectionItemPage = () => {
  const { slug = "", identifier = "" } = useParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const share = useCopy();
  const [imageFailed, setImageFailed] = useState(false);

  const collection = useCollectionDetail(slug);
  const contractAddress = collection.data?.contractAddress;

  const item = useItemDetail(contractAddress, identifier);
  const listing = useItemListing(slug, identifier);
  const lastSale = useItemLastSale(contractAddress, identifier, true);
  const stats = useCollectionStats(slug);
  const traitGroups = useCollectionTraits(slug, true);

  const name = item.data?.name;
  useEffect(() => {
    document.title = name ? `${name} — PureNFT` : "PureNFT - Collections";
    return () => {
      document.title = "PureNFT";
    };
  }, [name]);

  // How many items of the collection carry each trait value: "Background" → "Mint" → 1389
  const traitCounts = useMemo(() => {
    const counts = new Map<string, Map<string, number>>();
    for (const group of traitGroups.data ?? []) {
      counts.set(group.type, new Map(group.values.map(({ value, count }) => [value, count])));
    }
    return counts;
  }, [traitGroups.data]);

  // Everything on the page that describes this one item, as opposed to its collection
  const isThisItem = (query: Query) =>
    query.queryKey[0] === "opensea" &&
    String(query.queryKey[1]).startsWith("item-") &&
    query.queryKey[query.queryKey.length - 1] === identifier;
  const refreshing = useIsFetching({ predicate: isThisItem }) > 0;

  if (collection.isError) {
    const notFound = collection.error instanceof OpenSeaApiError && collection.error.status === 404;
    return (
      <Shell slug={slug}>
        {notFound ? (
          <Unavailable title="Collection not found" text="There is no collection at this address." />
        ) : (
          <Unavailable
            title="This item is unavailable right now"
            text="We couldn't load it. Please try again in a moment."
            onRetry={() => collection.refetch()}
          />
        )}
      </Shell>
    );
  }

  const collectionName = collection.data?.name;
  const hasNoItem = (collection.data && !contractAddress) || item.data === null;

  if (hasNoItem) {
    return (
      <Shell slug={slug} collectionName={collectionName}>
        <Unavailable title="Item not found" text={`This collection has no item #${identifier}.`} />
      </Shell>
    );
  }

  if (item.isError) {
    return (
      <Shell slug={slug} collectionName={collectionName}>
        <Unavailable
          title="This item is unavailable right now"
          text="We couldn't load it. Please try again in a moment."
          onRetry={() => item.refetch()}
        />
      </Shell>
    );
  }

  const detail = item.data;
  const totalSupply = collection.data?.totalSupply;

  return (
    <Shell slug={slug} collectionName={collectionName}>
      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-10">
        {/* Picture */}
        <div className="lg:sticky lg:top-28 lg:self-start">
          {!detail ? (
            <Skeleton className="aspect-square w-full rounded-2xl" />
          ) : detail.imageUrl && !imageFailed ? (
            <img
              src={detail.imageUrl}
              alt={detail.name}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="aspect-square w-full rounded-2xl border border-border bg-muted object-cover"
            />
          ) : (
            <div className="flex aspect-square w-full items-center justify-center rounded-2xl border border-border bg-muted text-muted-foreground">
              No image
            </div>
          )}
        </div>

        {/* Facts */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <Link
              to={`/collections/${encodeURIComponent(slug)}`}
              className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              <span className="truncate">{collectionName ?? <Skeleton className="h-4 w-32" />}</span>
              {collection.data?.isVerified && (
                <BadgeCheck className="h-4 w-4 shrink-0" aria-label="Verified on its home marketplace" />
              )}
            </Link>

            <div className="flex shrink-0 items-center">
              <button
                type="button"
                aria-label="Refresh"
                title="Refresh"
                onClick={() => queryClient.invalidateQueries({ predicate: isThisItem })}
                className={ICON_BUTTON}
              >
                <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={share.copied ? "Link copied" : "Copy link"}
                title={share.copied ? "Link copied" : "Copy link"}
                onClick={async () => {
                  if (await share.copy(window.location.href)) {
                    toast({ title: "Link copied", description: "The link to this NFT is in your clipboard.", variant: "success" });
                  }
                }}
                className={ICON_BUTTON}
              >
                {share.copied ? (
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              {detail?.openseaUrl && (
                <a
                  href={detail.openseaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open the original listing"
                  title="Open the original listing"
                  className={ICON_BUTTON}
                >
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          <h1 className="mt-2 font-display text-2xl font-bold text-foreground md:text-3xl">
            {detail ? detail.name : <Skeleton className="h-9 w-64 max-w-full" />}
          </h1>

          <p className="mt-2 flex min-h-6 flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            {detail?.owner ? (
              <>
                Owned by
                <span className="font-mono text-xs text-foreground" title={detail.owner}>
                  {shortenAddress(detail.owner)}
                </span>
                on
              </>
            ) : detail && detail.ownerCount > 1 ? (
              <>Owned by {formatCount(detail.ownerCount)} holders on</>
            ) : (
              detail && <>On</>
            )}
            {detail && (
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <TokenIcon token="eth" className="h-4 w-4" />
                Ethereum
              </span>
            )}
          </p>

          <Tabs defaultValue="overview" className="mt-6">
            <TabsList className="h-auto min-h-0 w-full justify-start gap-6 rounded-none border-b border-border bg-transparent p-0">
              <TabsTrigger value="overview" className={TAB_TRIGGER}>Overview</TabsTrigger>
              <TabsTrigger value="activity" className={TAB_TRIGGER}>Activity</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="mt-5 space-y-4">
              <ItemTrade
                slug={slug}
                identifier={identifier}
                collection={collection.data}
                detail={detail}
                listing={listing.data}
                listingPending={listing.isPending}
                listingFailed={listing.isError}
                lastSale={lastSale.data}
                floor={stats.data?.floor}
              />

              {/* Traits */}
              {(!detail || detail.traits.length > 0) && (
                <Panel title="Traits" count={detail?.traits.length}>
                  {!detail ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {Array.from({ length: 4 }, (_, index) => (
                        <Skeleton key={index} className="h-[66px] rounded-xl" />
                      ))}
                    </div>
                  ) : (
                    <dl className="grid gap-3 sm:grid-cols-2">
                      {detail.traits.map((trait) => {
                        const count = traitCounts.get(trait.type)?.get(trait.value);
                        return (
                          <div key={`${trait.type}:${trait.value}`} className="rounded-xl border border-border px-4 py-3">
                            <dt className="truncate text-xs text-muted-foreground">{trait.type}</dt>
                            <dd className="mt-1 flex items-baseline justify-between gap-3">
                              <span className="truncate text-sm font-medium text-foreground" title={trait.value}>
                                {trait.value}
                              </span>
                              {count !== undefined && totalSupply ? (
                                <span
                                  className="shrink-0 text-sm tabular-nums text-muted-foreground"
                                  title={`${formatCount(count)} of ${formatCount(totalSupply)} items have this`}
                                >
                                  {formatShare((count / totalSupply) * 100)}
                                </span>
                              ) : null}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  )}
                </Panel>
              )}

              {/* Details */}
              <Panel title="Details">
                <dl>
                  <DetailRow label="Contract address">
                    {contractAddress ? (
                      <>
                        <span className="font-mono text-xs" title={contractAddress}>{shortenAddress(contractAddress)}</span>
                        <CopyButton value={contractAddress} label="contract address" />
                      </>
                    ) : (
                      <Skeleton className="h-4 w-24" />
                    )}
                  </DetailRow>
                  <DetailRow label="Token ID">
                    <span className="max-w-[12rem] truncate font-mono text-xs" title={identifier}>{identifier}</span>
                  </DetailRow>
                  <DetailRow label="Token standard">
                    {detail ? detail.tokenStandard ?? EMPTY : <Skeleton className="h-4 w-16" />}
                  </DetailRow>
                  <DetailRow label="Chain">Ethereum</DetailRow>
                  <DetailRow label="Royalty">
                    {collection.data ? (
                      collection.data.royaltyPercent !== undefined ? `${collection.data.royaltyPercent}%` : EMPTY
                    ) : (
                      <Skeleton className="h-4 w-10" />
                    )}
                  </DetailRow>
                  {detail?.rarityRank !== undefined && (
                    <DetailRow label="Rarity rank">
                      <span className="tabular-nums">
                        {formatCount(detail.rarityRank)}
                        {totalSupply ? ` of ${formatCount(totalSupply)}` : ""}
                      </span>
                    </DetailRow>
                  )}
                </dl>
              </Panel>
            </TabsContent>

            <TabsContent value="activity" className="mt-5">
              <ItemActivity slug={slug} contractAddress={contractAddress} identifier={identifier} />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </Shell>
  );
};

export default CollectionItemPage;

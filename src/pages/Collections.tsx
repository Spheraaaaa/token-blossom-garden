import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { CollectionShowcase } from "@/components/collections/CollectionShowcase";
import { CollectionsTable } from "@/components/collections/CollectionsTable";
import { FEATURED_COLLECTION_SLUG, SHOWCASE_SIZE } from "@/config/featuredCollections";
import { useCollectionShowcase, useTopCollections } from "@/hooks/useOpenSeaCollections";
import {
  OpenSeaApiError,
  type CollectionPeriod,
  type CollectionSort,
  type CollectionSummary,
} from "@/lib/opensea";
import { cn } from "@/lib/utils";

const PERIODS: { value: CollectionPeriod; label: string }[] = [
  { value: "one_day", label: "24h" },
  { value: "seven_days", label: "7d" },
  { value: "thirty_days", label: "30d" },
];

const Collections = () => {
  useEffect(() => {
    document.title = "PureNFT - Collections";
    return () => {
      document.title = "PureNFT";
    };
  }, []);

  const [period, setPeriod] = useState<CollectionPeriod>("one_day");
  const [sort, setSort] = useState<CollectionSort>("volume");

  const {
    data,
    error,
    isPending,
    isError,
    isPlaceholderData,
    isFetchingNextPage,
    isFetchNextPageError,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useTopCollections({ period, sort });

  // The ranking moves between requests, so a collection can show up on two pages
  const rows = useMemo(() => {
    const seen = new Set<string>();
    const unique: CollectionSummary[] = [];
    for (const page of data?.pages ?? []) {
      for (const row of page.collections) {
        if (seen.has(row.slug)) continue;
        seen.add(row.slug);
        unique.push(row);
      }
    }
    return unique;
  }, [data]);

  const periodLabel = PERIODS.find((option) => option.value === period)?.label ?? "";
  const failedToLoad = isError && rows.length === 0;
  const isEmpty = !isPending && !isError && rows.length === 0;
  const needsApiKey = error instanceof OpenSeaApiError && error.isConfigurationError;
  const rateLimited = error instanceof OpenSeaApiError && error.isRateLimited;

  // Without an answer from OpenSea there is nothing to show off: the page then opens
  // with its heading, as it does without the showcase
  const showcase = useCollectionShowcase(FEATURED_COLLECTION_SLUG, SHOWCASE_SIZE);
  const hasShowcase = showcase.isPending || showcase.collections.length > 0;

  return (
    <div className="relative min-h-screen bg-background">
      {hasShowcase && (
        <section id="showcase" aria-label="Featured collections">
          <CollectionShowcase
            collections={showcase.collections}
            featuredSlug={FEATURED_COLLECTION_SLUG}
            isPending={showcase.isPending}
          />
        </section>
      )}

      <div
        className={cn(
          "container relative mx-auto px-4 pb-16 sm:px-6",
          hasShowcase ? "pt-12 md:pt-16" : "pt-24 md:pt-28",
        )}
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-display text-3xl font-bold text-foreground md:text-5xl">Collections</h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground md:text-lg">
              Top Ethereum NFT collections, ranked by live market data.
            </p>
          </div>

          <div
            role="group"
            aria-label="Time period"
            className="flex shrink-0 gap-1 self-start rounded-full border border-border bg-card p-1 md:self-auto"
          >
            {PERIODS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={option.value === period}
                onClick={() => setPeriod(option.value)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm font-medium tabular-nums transition-colors",
                  option.value === period
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8">
          {failedToLoad ? (
            <div role="alert" className="rounded-2xl border border-border bg-card px-6 py-14 text-center">
              <h2 className="font-display text-xl font-semibold text-foreground">
                Collections are unavailable right now
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
                We couldn't load the market data. Please try again in a moment.
              </p>
              {import.meta.env.DEV && needsApiKey && (
                <p className="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
                  Developer note: set <code className="text-foreground">OPENSEA_API_KEY</code> in{" "}
                  <code className="text-foreground">.env.local</code> and restart the dev server.
                </p>
              )}
              {import.meta.env.DEV && rateLimited && (
                <p className="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
                  Developer note: the OpenSea API key has used up its requests for this minute.
                </p>
              )}
              <Button variant="outline" className="mt-6 rounded-full border-border px-6" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          ) : isEmpty ? (
            <div className="rounded-2xl border border-border bg-card px-6 py-14 text-center text-muted-foreground">
              No collections to show for this period. Try another one.
            </div>
          ) : (
            <>
              <CollectionsTable
                rows={rows}
                period={period}
                periodLabel={periodLabel}
                sort={sort}
                onSort={setSort}
                isLoading={isPending}
                isRefreshing={isPlaceholderData}
              />

              {hasNextPage && !isPlaceholderData && (
                <div className="mt-6 flex justify-center">
                  <Button
                    variant="outline"
                    className="rounded-full border-border px-6"
                    disabled={isFetchingNextPage}
                    onClick={() => fetchNextPage()}
                  >
                    {isFetchingNextPage
                      ? "Loading..."
                      : isFetchNextPageError
                        ? "Couldn't load more — try again"
                        : "Load more"}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Collections;

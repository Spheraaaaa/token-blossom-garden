import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { CollectionRail } from "@/components/marketplace/CollectionRail";
import { FeedStage } from "@/components/marketplace/FeedStage";
import { FeedWall } from "@/components/marketplace/FeedWall";
import { SalesTape } from "@/components/marketplace/SalesTape";
import { Button } from "@/components/ui/button";
import { FEED_BATCH, useMarketFeed } from "@/hooks/useMarketFeed";
import { useEthUsdPrice } from "@/hooks/useOpenSeaCollections";
import { timeAgo } from "@/lib/collectionFormat";
import { OpenSeaApiError, type FeedSource } from "@/lib/opensea";
import { cn } from "@/lib/utils";

// Which of OpenSea's lists the collections are taken from, and how the page says so
const SOURCES: { value: FeedSource; label: string; from: string }[] = [
  { value: "trending", label: "Trending", from: "the Ethereum collections trending today" },
  { value: "drops", label: "New drops", from: "the newest Ethereum collections, the ones just minted" },
  { value: "top", label: "Top volume", from: "the Ethereum collections with the most volume in 24 hours" },
];

const Marketplace = () => {
  useEffect(() => {
    document.title = "PureNFT - Marketplace";
    return () => {
      document.title = "PureNFT";
    };
  }, []);

  // The source is part of the address, so a view can be linked to and survives a reload
  const [params, setParams] = useSearchParams();
  const source = SOURCES.find((option) => option.value === params.get("source")) ?? SOURCES[0];
  // The home page's search action sends its words here
  const [initialQuery] = useState(() => params.get("query") ?? "");

  const [collectionCount, setCollectionCount] = useState(FEED_BATCH);
  const [activeSlug, setActiveSlug] = useState<string>();

  const feed = useMarketFeed(source.value, collectionCount);
  const { price: ethUsd } = useEthUsdPrice();

  const changeSource = (next: FeedSource) => {
    if (next === source.value) return;
    setCollectionCount(FEED_BATCH);
    setActiveSlug(undefined);
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === SOURCES[0].value) updated.delete("source");
        else updated.set("source", next);
        return updated;
      },
      { replace: true },
    );
  };

  const needsApiKey = feed.error instanceof OpenSeaApiError && feed.error.isConfigurationError;
  const rateLimited = feed.error instanceof OpenSeaApiError && feed.error.isRateLimited;
  const isEmpty = !feed.isPending && !feed.isError && feed.items.length === 0;

  return (
    <div className="relative min-h-screen bg-background">
      <div className="container mx-auto px-4 pt-8 sm:px-6 md:pt-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-display text-[2.75rem] font-bold leading-[1.02] tracking-[-0.03em] text-foreground md:text-6xl">
              Just listed
            </h1>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground md:text-lg">
              Single NFTs pulled from {source.from}, each at the price it was last listed for.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Where the collections come from"
              className="flex shrink-0 gap-1 rounded-full border border-border bg-card p-1"
            >
              {SOURCES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={option.value === source.value}
                  onClick={() => changeSource(option.value)}
                  className={cn(
                    "whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                    option.value === source.value
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={feed.refresh}
              disabled={feed.isPending || feed.isRefreshing}
              title="Read the listings again"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm tabular-nums text-muted-foreground transition-colors enabled:hover:border-primary/40 enabled:hover:text-foreground disabled:opacity-70"
            >
              <RefreshCw
                className={cn("h-4 w-4", (feed.isPending || feed.isRefreshing) && "animate-spin")}
                aria-hidden="true"
              />
              <span className="sr-only">Refresh the listings. </span>
              {feed.updatedAt > 0 ? `Updated ${timeAgo(feed.updatedAt)}` : "Loading"}
            </button>
          </div>
        </div>

        {feed.isError ? (
          <div role="alert" className="mt-10 rounded-2xl border border-border bg-card px-6 py-14 text-center">
            <h2 className="font-display text-xl font-semibold text-foreground">The listings are unavailable right now</h2>
            <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
              We couldn't read the market data. Please try again in a moment.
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
            <Button variant="outline" className="mt-6 rounded-full border-border px-6" onClick={feed.refresh}>
              Try again
            </Button>
          </div>
        ) : isEmpty ? (
          <div className="mt-10 rounded-2xl border border-border bg-card px-6 py-14 text-center text-muted-foreground">
            <p className="mx-auto max-w-md">
              Nothing has been listed in these collections lately. Try another source above.
            </p>
          </div>
        ) : (
          <section aria-label="Newest listings" className="mt-8">
            <FeedStage lots={feed.lots} isLoading={feed.isPending} ethUsd={ethUsd} />
          </section>
        )}
      </div>

      {!feed.isError && !isEmpty && (
        <>
          <section aria-label="Latest sales" className="mt-10 md:mt-14">
            <SalesTape sales={feed.sales} />
          </section>

          <div className="container mx-auto px-4 pb-24 sm:px-6">
            <section aria-label="Collections in the feed" className="mt-14 md:mt-20">
              <CollectionRail
                collections={feed.collections}
                activeSlug={activeSlug}
                onSelect={setActiveSlug}
                isLoading={feed.isPending}
              />
            </section>

            <section aria-label="All listings" className="mt-14 md:mt-20">
              <FeedWall
                // A new wall for a new source: its search and filters start over
                key={source.value}
                items={feed.items}
                collections={feed.collections}
                activeSlug={activeSlug}
                onSelectCollection={setActiveSlug}
                isLoading={feed.isPending}
                ethUsd={ethUsd}
                initialQuery={initialQuery}
                hasMoreCollections={feed.hasMoreCollections}
                isLoadingMore={feed.isLoadingMore}
                onLoadMoreCollections={() => setCollectionCount(collectionCount + FEED_BATCH)}
              />
            </section>
          </div>
        </>
      )}
    </div>
  );
};

export default Marketplace;

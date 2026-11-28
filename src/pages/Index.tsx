import { useEffect, useMemo, lazy, Suspense } from "react";
import { itemPath, useMarketFeed } from "@/hooks/useMarketFeed";
import { useEthUsdPrice, useMarketPulse } from "@/hooks/useOpenSeaCollections";
import { formatAmount } from "@/lib/collectionFormat";
import { HeroSection } from "@/components/home/HeroSection";
import { MarketTicker } from "@/components/home/MarketTicker";
import type { Lot } from "@/components/home/LotSlider";

// Lazy load non-critical components to improve TTI
const SpotlightBanners = lazy(() => import("@/components/home/SpotlightBanners").then(module => ({ default: module.SpotlightBanners })));
const FreshNfts = lazy(() => import("@/components/home/FreshNfts").then(module => ({ default: module.FreshNfts })));
const HowItWorksSection = lazy(() => import("@/components/home/HowItWorksSection").then(module => ({ default: module.HowItWorksSection })));
const MarketBoard = lazy(() => import("@/components/home/MarketBoard").then(module => ({ default: module.MarketBoard })));
const StatsSection = lazy(() => import("@/components/home/StatsSection").then(module => ({ default: module.StatsSection })));
const ClosingBand = lazy(() => import("@/components/home/ClosingBand").then(module => ({ default: module.ClosingBand })));

// Collections the page's freshly listed pieces are pulled from: one request each
const FEED_COLLECTIONS = 6;
// Pieces in the slider of the first screen: the newest listing of that many collections
const HERO_LOTS = 5;
// Pieces in the row further down
const FRESH_PIECES = 10;
// Collections on the ticker tape; the banners under it are picked from the same list
const PULSE_SIZE = 12;

const Index = () => {
  useEffect(() => {
    const prevTitle = document.title;
    const title = "PureNFT: Buy & Sell NFTs | NFT Marketplace";
    document.title = title;

    const descContent = "PureNFT: freshly listed NFTs and live market data on the top Ethereum collections, in one place.";
    let metaDesc = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.name = 'description';
      document.head.appendChild(metaDesc);
    }
    metaDesc.content = descContent;

    let linkCanonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!linkCanonical) {
      linkCanonical = document.createElement('link');
      linkCanonical.rel = 'canonical';
      document.head.appendChild(linkCanonical);
    }
    linkCanonical.href = window.location.origin + '/';

    const ldJson = {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "PureNFT",
      url: window.location.origin + "/",
      potentialAction: {
        "@type": "SearchAction",
        target: window.location.origin + "/marketplace?query={search_term_string}",
        "query-input": "required name=search_term_string"
      }
    } as const;

    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.text = JSON.stringify(ldJson);
    document.head.appendChild(script);

    return () => {
      document.title = prevTitle;
      if (script && script.parentNode) script.parentNode.removeChild(script);
    };
  }, []);

  // Single NFTs just put up for sale in the collections trending today: the same feed
  // the marketplace shows, so going there from here costs no new requests
  const feed = useMarketFeed("trending", FEED_COLLECTIONS);
  const { price: ethUsd } = useEthUsdPrice();
  const pulse = useMarketPulse(PULSE_SIZE);

  // The newest listing of each collection, for the first screen
  const heroLots = useMemo<Lot[]>(
    () =>
      feed.lots.slice(0, HERO_LOTS).flatMap((item) =>
        item.imageUrl
          ? [
              {
                id: item.key,
                name: item.name,
                image: item.largeImageUrl ?? item.imageUrl,
                thumbnail: item.imageUrl,
                price: formatAmount(item.price),
                collection: item.collectionName,
                href: itemPath(item),
              },
            ]
          : [],
      ),
    [feed.lots],
  );

  // The row further down carries on where the slider stops
  const freshItems = useMemo(() => {
    const onShow = new Set(heroLots.map((lot) => lot.id));
    return feed.items.filter((item) => !onShow.has(item.key)).slice(0, FRESH_PIECES);
  }, [feed.items, heroLots]);

  return (
    <div className="relative min-h-screen bg-background">
      <section id="hero" aria-label="Hero">
        <HeroSection lots={heroLots} isLoadingLots={feed.isPending} />
      </section>

      <section id="ticker" aria-label="Floor prices of today's top collections">
        <MarketTicker rows={pulse.rows} isPending={pulse.isPending} />
      </section>

      <Suspense fallback={<div className="h-64" aria-hidden="true" />}>
        <section id="spotlight" aria-label="Collections leading the market today">
          <SpotlightBanners rows={pulse.rows} isSettled={pulse.isSettled} />
        </section>

        <section id="fresh" aria-label="New in the marketplace" className="border-y border-border/60 bg-card/40">
          <FreshNfts items={freshItems} isPending={feed.isPending} ethUsd={ethUsd} />
        </section>

        <section id="how-it-works" aria-label="How it works">
          <HowItWorksSection />
        </section>

        <section id="market-board" aria-label="Today's market ranking" className="border-y border-border/60 bg-card/40">
          <MarketBoard rows={pulse.rows} isPending={pulse.isPending} isSettled={pulse.isSettled} />
        </section>

        <section id="stats" aria-label="Platform statistics">
          <StatsSection />
        </section>

        <section id="closing" aria-label="Get started" className="border-t border-border/60">
          <ClosingBand lots={heroLots} />
        </section>
      </Suspense>
    </div>
  );
};

export default Index;

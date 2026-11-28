import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { FreshCard } from "@/components/marketplace/FreshCard";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { Skeleton } from "@/components/ui/skeleton";
import type { FeedItem } from "@/hooks/useMarketFeed";

const SLIDE_WIDTH = "pl-4 basis-[62%] sm:basis-[38%] md:basis-[30%] lg:basis-1/4 xl:basis-1/5";
const SKELETON_SLIDES = 5;
const ARROW =
  "static h-11 w-11 translate-y-0 border-border bg-card hover:border-primary/50 hover:bg-card hover:text-primary";

interface FreshNftsProps {
  /** Freshly listed pieces the page does not already show above */
  items: FeedItem[];
  isPending: boolean;
  /** Dollar price of one ETH */
  ethUsd?: number;
}

/** A row of single NFTs that were just put up for sale, each a card that leads to the piece */
export const FreshNfts = ({ items, isPending, ethUsd }: FreshNftsProps) => {
  // Nothing to show is not worth a heading
  if (!isPending && items.length === 0) return null;

  return (
    <div className="container mx-auto px-4 py-20 sm:px-6 md:py-28">
      <Carousel className="w-full" opts={{ align: "start" }}>
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl font-bold text-foreground md:text-5xl">New in the marketplace</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Single NFTs just put up for sale in the collections trending today, at the price they were listed for.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/marketplace"
              className="group inline-flex w-fit items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary"
            >
              Whole marketplace
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
            <CarouselPrevious className={ARROW} />
            <CarouselNext className={ARROW} />
          </div>
        </div>

        <CarouselContent className="-ml-4 mt-10">
          {isPending
            ? Array.from({ length: SKELETON_SLIDES }, (_, index) => (
                <CarouselItem key={index} className={SLIDE_WIDTH}>
                  <div className="rounded-xl border border-border bg-card p-2">
                    <Skeleton className="aspect-square w-full rounded-lg" />
                    <Skeleton className="mx-1 mt-3 h-3 w-20" />
                    <Skeleton className="mx-1 mt-2 h-4 w-16" />
                    <Skeleton className="mx-1 mb-2 mt-2.5 h-5 w-24" />
                  </div>
                </CarouselItem>
              ))
            : items.map((item) => (
                <CarouselItem key={item.key} className={SLIDE_WIDTH}>
                  <FreshCard item={item} ethUsd={ethUsd} />
                </CarouselItem>
              ))}
        </CarouselContent>
      </Carousel>
    </div>
  );
};

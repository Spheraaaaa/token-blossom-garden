import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { FloorChange } from "@/components/collections/FloorChange";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCollectionStats,
  useFloorHistory,
  useTopCollections,
  type MarketPulseRow,
} from "@/hooks/useOpenSeaCollections";
import { formatAmount, formatCount } from "@/lib/collectionFormat";
import { bannerStillUrl, type CollectionSummary } from "@/lib/opensea";
import { cn } from "@/lib/utils";

/** What a collection did today to be shown here */
type Role = "volume" | "sales" | "mover";

interface Spotlight {
  role: Role;
  collection: CollectionSummary;
}

const SLIDE_WIDTH = "basis-[90%] sm:basis-[78%] lg:basis-[62%]";
const BANNER_HEIGHT = "h-[20rem] md:h-[24rem]";
const ARROW =
  "static h-11 w-11 translate-y-0 border-border bg-card hover:border-primary/50 hover:bg-card hover:text-primary";

// The sentence under the collection's name: the fact that earned it the banner
const RoleLine = ({ role, slug }: { role: Role; slug: string }) => {
  const stats = useCollectionStats(slug);
  const history = useFloorHistory(slug, "one_day");

  const pending = <Skeleton className="inline-block h-5 w-24 align-middle" />;
  const lines: Record<Role, ReactNode> = {
    volume: (
      <>
        Leads today's volume with{" "}
        <strong className="font-semibold text-white">
          {stats.isPending ? pending : formatAmount(stats.data?.volume.one_day)}
        </strong>{" "}
        traded in 24 hours
      </>
    ),
    sales: (
      <>
        Most sales today:{" "}
        <strong className="font-semibold text-white">
          {stats.isPending ? pending : formatCount(stats.data?.sales.one_day)}
        </strong>{" "}
        in 24 hours
      </>
    ),
    mover: (
      <>
        Biggest floor rise among today's leaders:{" "}
        <strong className="font-semibold">
          {history.isPending ? pending : <FloorChange percent={history.data?.changePercent} />}
        </strong>{" "}
        in 24 hours
      </>
    ),
  };

  return (
    <span className="mt-2 block text-sm text-white/80 md:text-base">
      {lines[role]}
      <span className="mt-1 block tabular-nums text-white/60">
        Floor {stats.isPending ? pending : formatAmount(stats.data?.floor)}
      </span>
    </span>
  );
};

const SpotlightBanner = ({ role, collection }: Spotlight) => {
  const banner = bannerStillUrl(collection.banner);
  // Without a banner of its own the collection's picture fills in, blurred: it is a
  // small square, not made to be shown this wide
  const [failedUrl, setFailedUrl] = useState<string>();
  const picture = banner && banner !== failedUrl ? banner : collection.coverUrl;
  const isBanner = picture === banner;

  return (
    <Link
      to={`/collections/${encodeURIComponent(collection.slug)}`}
      className={cn(
        "group relative block overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-300 hover:border-primary/50",
        BANNER_HEIGHT,
      )}
    >
      {picture && picture !== failedUrl && (
        <img
          src={picture}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(picture)}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]",
            !isBanner && "scale-125 opacity-60 blur-2xl group-hover:scale-125",
          )}
        />
      )}
      {/* Over the blur, the picture itself at the size it was made for */}
      {!isBanner && picture && picture !== failedUrl && (
        <img
          src={picture}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute left-5 top-5 h-24 w-24 rounded-xl border border-white/15 object-cover shadow-xl shadow-black/50 sm:left-7 sm:top-7 md:h-28 md:w-28"
        />
      )}
      {/* Banners come in every colour: the text needs its own dark ground */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-4/5 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
      />

      <span className="absolute inset-x-0 bottom-0 block p-5 sm:p-7">
        <span className="block truncate font-display text-2xl font-bold text-white md:text-4xl">
          {collection.name}
        </span>
        <RoleLine role={role} slug={collection.slug} />
        <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white">
          Open collection
          <ArrowRight
            className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </span>
    </Link>
  );
};

interface SpotlightBannersProps {
  /** Today's top collections by volume with their numbers */
  rows: MarketPulseRow[];
  /** Every one of them has its numbers, so the biggest floor rise can be named */
  isSettled: boolean;
}

/**
 * Three collections that stand out today, each on a banner of its own artwork: the one
 * with the most volume, the one with the most sales, and the one whose floor rose most.
 */
export const SpotlightBanners = ({ rows, isSettled }: SpotlightBannersProps) => {
  const bySales = useTopCollections({ period: "one_day", sort: "sales" });

  const spotlights = useMemo(() => {
    const chosen: Spotlight[] = [];
    // One banner per collection: a collection that leads twice keeps its first title
    const add = (role: Role, candidates: (CollectionSummary | undefined)[]) => {
      const collection = candidates.find(
        (candidate) => candidate && !chosen.some((spotlight) => spotlight.collection.slug === candidate.slug),
      );
      if (collection) chosen.push({ role, collection });
    };

    add("volume", rows.map((row) => row.collection));
    add("sales", bySales.data?.pages[0]?.collections ?? []);
    if (isSettled) {
      const risers = rows
        .filter((row) => (row.history?.changePercent ?? 0) > 0)
        .sort((a, b) => (b.history?.changePercent ?? 0) - (a.history?.changePercent ?? 0));
      add("mover", risers.map((row) => row.collection));
    }
    return chosen;
  }, [rows, bySales.data, isSettled]);

  const isPending = rows.length === 0 && bySales.isPending;
  if (!isPending && spotlights.length === 0) return null;

  return (
    <div className="container mx-auto px-4 py-20 sm:px-6 md:py-28">
      <Carousel className="w-full" opts={{ align: "start" }}>
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl font-bold text-foreground md:text-5xl">Leading the market today</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Picked from the live market ranking of Ethereum collections, not by us.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/collections"
              className="group inline-flex w-fit items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary"
            >
              All collections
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
            ? Array.from({ length: 2 }, (_, index) => (
                <CarouselItem key={index} className={cn("pl-4", SLIDE_WIDTH)}>
                  <Skeleton className={cn("w-full rounded-2xl", BANNER_HEIGHT)} />
                </CarouselItem>
              ))
            : spotlights.map((spotlight) => (
                <CarouselItem key={spotlight.collection.slug} className={cn("pl-4", SLIDE_WIDTH)}>
                  <SpotlightBanner {...spotlight} />
                </CarouselItem>
              ))}
        </CarouselContent>
      </Carousel>
    </div>
  );
};

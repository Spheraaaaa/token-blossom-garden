import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BadgeCheck, Pause, Play } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useCollectionStats, useFloorHistory } from "@/hooks/useOpenSeaCollections";
import { formatAmount } from "@/lib/collectionFormat";
import type { CollectionSummary } from "@/lib/opensea";
import { cn } from "@/lib/utils";
import { FloorChange } from "./FloorChange";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const isNarrowScreen = () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;

// Banners are drawn about three times as wide as they are tall, so little of one is cut off
const HERO_HEIGHT = "h-[24rem] sm:h-[26rem] lg:h-[30rem]";
// How long a banner takes to fade in over the one before it: the duration-700 class below
const FADE_MS = 700;

// Two cards and the edge of a third on a phone, six across on a wide screen
const CARD_WIDTH =
  "w-[44%] shrink-0 snap-start sm:w-[calc((100%-1.5rem)/3)] md:w-[calc((100%-2.25rem)/4)] lg:w-[calc((100%-3rem)/5)] xl:w-[calc((100%-3.75rem)/6)]";
const SKELETON_CARDS = 6;

interface BannerProps {
  collection: CollectionSummary;
  /** Whether a video banner should be running */
  playing: boolean;
  /** Called once the banner covers whatever was shown before it */
  onShown: (slug: string) => void;
}

/**
 * One collection's banner filling the hero. It stays transparent until it has something
 * to show, so the banner before it remains on screen while this one loads.
 */
const Banner = ({ collection, playing, onShown }: BannerProps) => {
  const { slug, banner, coverUrl } = collection;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [videoState, setVideoState] = useState<"loading" | "ready" | "failed">("loading");
  const [failedStills, setFailedStills] = useState(0);
  const [videoUrl] = useState(() =>
    banner?.kind === "video" ? (banner.smallUrl && isNarrowScreen() ? banner.smallUrl : banner.url) : undefined,
  );

  // Pictures to try in turn: the banner itself (for a video, its still frame), then the
  // collection's own picture. That one is a small square, so it is shown as a blur.
  const bannerStill = banner?.kind === "video" ? banner.posterUrl : banner?.url;
  const stills = [
    ...(bannerStill ? [{ url: bannerStill, isBanner: true }] : []),
    ...(coverUrl ? [{ url: coverUrl, isBanner: false }] : []),
  ];
  const still = stills.at(failedStills);
  const hasVideo = banner?.kind === "video" && videoState !== "failed";

  // Nothing to wait for: the collection has no picture, or none of them loaded
  useEffect(() => {
    if (!still && !hasVideo) setVisible(true);
  }, [still, hasVideo]);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => onShown(slug), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [visible, onShown, slug]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!playing) {
      video.pause();
      return;
    }
    // Browsers start a video by themselves only when it is muted, and React does not
    // write the attribute. A refusal (a battery saver, for one) leaves the still frame.
    video.muted = true;
    void video.play().catch(() => undefined);
  }, [playing, hasVideo]);

  return (
    <div
      className={cn(
        "absolute inset-0 transition-opacity duration-700 ease-out",
        visible ? "opacity-100" : "opacity-0",
      )}
    >
      {still && (
        <img
          key={still.url}
          src={still.url}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setVisible(true)}
          onError={() => setFailedStills((count) => count + 1)}
          className={cn("absolute inset-0 h-full w-full object-cover", !still.isBanner && "scale-125 blur-2xl")}
        />
      )}
      {hasVideo && (
        <video
          ref={videoRef}
          src={videoUrl}
          muted
          loop
          playsInline
          disablePictureInPicture
          preload={playing ? "auto" : "metadata"}
          tabIndex={-1}
          aria-hidden="true"
          onLoadedData={() => {
            setVideoState("ready");
            setVisible(true);
          }}
          onError={() => setVideoState("failed")}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-500",
            videoState === "ready" ? "opacity-100" : "opacity-0",
          )}
        />
      )}
    </div>
  );
};

interface ShowcaseCardProps {
  collection: CollectionSummary;
  isActive: boolean;
  onSelect: (slug: string) => void;
}

// The list gives only the name and picture: each card loads its own numbers, the same
// two requests a row of the Collections table makes
const ShowcaseCard = ({ collection, isActive, onSelect }: ShowcaseCardProps) => {
  const stats = useCollectionStats(collection.slug);
  const history = useFloorHistory(collection.slug, "one_day");
  const [coverFailed, setCoverFailed] = useState(false);

  return (
    <button
      type="button"
      aria-pressed={isActive}
      onClick={() => onSelect(collection.slug)}
      className={cn(
        "group relative block aspect-[4/3] w-full overflow-hidden rounded-xl border bg-muted text-left transition-colors duration-300",
        isActive ? "border-primary" : "border-border hover:border-primary/50",
      )}
    >
      {collection.coverUrl && !coverFailed && (
        <img
          src={collection.coverUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
      )}
      {/* Pictures come in every colour: the text needs its own dark ground */}
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/5 to-black/80" />

      <span className="absolute inset-x-3 top-2.5 truncate font-display text-sm font-semibold text-white">
        {collection.name}
      </span>

      <span className="absolute inset-x-3 bottom-2.5 flex flex-col gap-0.5 tabular-nums">
        <span className="text-sm font-semibold text-white">
          <span className="sr-only">Floor price </span>
          {stats.isPending ? (
            <span className="inline-block h-4 w-16 animate-pulse rounded bg-white/20 align-middle" />
          ) : (
            formatAmount(stats.data?.floor)
          )}
        </span>
        <span className="flex items-center gap-1.5 text-xs">
          {history.isPending ? (
            <span className="inline-block h-3 w-10 animate-pulse rounded bg-white/20" />
          ) : (
            <FloorChange percent={history.data?.changePercent} />
          )}
          <span className="text-white/60">24h</span>
        </span>
      </span>
    </button>
  );
};

interface SliderProps {
  collections: CollectionSummary[];
  activeSlug: string;
  onSelect: (slug: string) => void;
}

const SLIDER_ARROW =
  "absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background/85 text-foreground backdrop-blur transition-colors hover:border-primary/50 hover:text-primary md:inline-flex";

const Slider = ({ collections, activeSlug, onSelect }: SliderProps) => {
  const trackRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: true });

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const measure = () => {
      const atStart = track.scrollLeft <= 1;
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
      setEdges((current) => (current.atStart === atStart && current.atEnd === atEnd ? current : { atStart, atEnd }));
    };

    measure();
    track.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => {
      track.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [collections.length]);

  const scrollByPage = (direction: 1 | -1) => {
    const track = trackRef.current;
    track?.scrollBy({ left: direction * track.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <div className="relative mt-4">
      {/* The padding keeps a focused card's outline from being cut off by the scroll box */}
      <ul
        ref={trackRef}
        className="-m-1 flex snap-x snap-mandatory scroll-px-1 gap-3 overflow-x-auto p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {collections.map((collection) => (
          <li key={collection.slug} className={CARD_WIDTH}>
            <ShowcaseCard collection={collection} isActive={collection.slug === activeSlug} onSelect={onSelect} />
          </li>
        ))}
      </ul>

      {!edges.atStart && (
        <button
          type="button"
          aria-label="Previous collections"
          onClick={() => scrollByPage(-1)}
          className={cn(SLIDER_ARROW, "left-2")}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {!edges.atEnd && (
        <button
          type="button"
          aria-label="More collections"
          onClick={() => scrollByPage(1)}
          className={cn(SLIDER_ARROW, "right-2")}
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

interface CollectionShowcaseProps {
  collections: CollectionSummary[];
  /** The collection picked by hand; the others are there by rank */
  featuredSlug: string;
  isPending: boolean;
}

/**
 * The top of the Collections page: one collection shown large over its banner, and under
 * it a row of collections to put there instead.
 */
export const CollectionShowcase = ({ collections, featuredSlug, isPending }: CollectionShowcaseProps) => {
  const heroRef = useRef<HTMLDivElement>(null);
  const [selectedSlug, setSelectedSlug] = useState<string>();
  // The collection whose banner has finished fading in: the one before it is kept under
  // the next until then
  const [settledSlug, setSettledSlug] = useState<string>();
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [inView, setInView] = useState(true);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string>();

  const handleShown = useCallback((slug: string) => setSettledSlug(slug), []);

  // A video nobody is looking at is not worth the battery
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  const active = collections.find((collection) => collection.slug === selectedSlug) ?? collections.at(0);
  if (!active && !isPending) return null;

  const settled = collections.find((collection) => collection.slug === settledSlug);
  const layers = active ? (settled && settled.slug !== active.slug ? [settled, active] : [active]) : [];
  const avatarUrl = active?.coverUrl && active.coverUrl !== failedAvatarUrl ? active.coverUrl : undefined;

  return (
    <div className="container mx-auto px-4 pt-8 sm:px-6 md:pt-12">
      <div
        ref={heroRef}
        className={cn("relative overflow-hidden rounded-2xl border border-border bg-card", HERO_HEIGHT)}
      >
        {active ? (
          <>
            {layers.map((layer) => (
              <Banner
                key={layer.slug}
                collection={layer}
                playing={!paused && inView && layer.slug === active.slug}
                onShown={handleShown}
              />
            ))}

            {/* Banners come in every colour: the text needs its own dark ground */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-background/95 via-background/45 to-transparent"
            />
            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-2/3 bg-gradient-to-r from-background/55 to-transparent"
            />

            <div className="relative flex h-full flex-col justify-end p-5 sm:p-8">
              <div className="max-w-xl" aria-live="polite">
                <p className="text-xs font-medium uppercase tracking-wider text-foreground/70">
                  {active.slug === featuredSlug ? "Featured collection" : "Top by 24h volume"}
                </p>
                <h2 className="mt-2 flex items-center gap-2 font-display text-3xl font-bold text-foreground md:text-5xl">
                  <span className="truncate">{active.name}</span>
                  {active.isVerified && (
                    <BadgeCheck className="h-6 w-6 shrink-0 text-primary" aria-label="Verified on its home marketplace" />
                  )}
                </h2>
                {active.description && (
                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-foreground/80 md:text-base">
                    {active.description}
                  </p>
                )}
                <Link
                  to={`/collections/${encodeURIComponent(active.slug)}`}
                  className="btn-brand group mt-5 inline-flex max-w-full items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold"
                >
                  <span className="truncate">Explore {active.name}</span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </div>

            {avatarUrl && (
              <img
                key={avatarUrl}
                src={avatarUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setFailedAvatarUrl(avatarUrl)}
                className="absolute bottom-8 right-8 hidden h-16 w-16 rounded-xl border border-white/20 bg-muted object-cover shadow-lg shadow-black/40 sm:block"
              />
            )}

            {active.banner?.kind === "video" && (
              <button
                type="button"
                onClick={() => setPaused((current) => !current)}
                aria-label={paused ? "Play the banner video" : "Pause the banner video"}
                className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-background/60 text-foreground backdrop-blur transition-colors hover:bg-background/85 sm:right-4 sm:top-4"
              >
                {paused ? (
                  <Play className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}
          </>
        ) : (
          <Skeleton className="h-full w-full rounded-none" />
        )}
      </div>

      {active ? (
        <Slider collections={collections} activeSlug={active.slug} onSelect={setSelectedSlug} />
      ) : (
        <div className="mt-4 flex gap-3 overflow-hidden" aria-hidden="true">
          {Array.from({ length: SKELETON_CARDS }, (_, index) => (
            <Skeleton key={index} className={cn(CARD_WIDTH, "aspect-[4/3] rounded-xl")} />
          ))}
        </div>
      )}
    </div>
  );
};

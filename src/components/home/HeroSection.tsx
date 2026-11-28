import { Link } from "react-router-dom";
import { Activity, ArrowRight, Image, Layers } from "lucide-react";
import { LotSlider, type Lot } from "./LotSlider";

// What the site shows, in three words each: said plainly next to the two ways in
const facts = [
  { icon: Activity, text: "Live market prices" },
  { icon: Layers, text: "Top Ethereum collections" },
  { icon: Image, text: "Freshly listed NFTs" },
];

const stats = [
  { value: "50K+", label: "Active Users" },
  { value: "$100M+", label: "Trading Volume" },
  { value: "1M+", label: "NFTs Created" },
];

/** Staggered entrance delay for the hero's single motion moment. */
const rise = (step: number) => ({ animationDelay: `${80 + step * 90}ms` });

interface HeroSectionProps {
  /** Freshly listed pieces for the slider beside the headline */
  lots: Lot[];
  isLoadingLots: boolean;
}

export const HeroSection = ({ lots, isLoadingLots }: HeroSectionProps) => {
  const hasSlider = isLoadingLots || lots.length > 0;

  return (
    <div className="relative overflow-hidden">
      <div className="container relative mx-auto px-4 pb-20 pt-10 sm:px-6 md:pb-28 md:pt-16">
        <div
          className={
            hasSlider
              ? "grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,31rem)] lg:gap-16 xl:gap-24"
              : "max-w-4xl"
          }
        >
          <div>
            <h1
              className="hero-rise font-display text-[2.75rem] font-bold leading-[1.02] tracking-[-0.035em] sm:text-6xl md:text-7xl xl:text-[5.5rem]"
              style={rise(0)}
            >
              <span className="block text-foreground">NFT art,</span>
              <span className="block text-primary">live market.</span>
            </h1>

            <p
              className="hero-rise mt-7 max-w-xl text-lg leading-relaxed text-muted-foreground md:text-xl"
              style={rise(1)}
            >
              Browse <span className="font-semibold text-foreground">freshly listed NFTs</span> and follow the
              top Ethereum collections at
              <span className="font-semibold text-foreground"> live market prices</span>.
            </p>

            <div className="hero-rise mt-9 flex flex-wrap items-center gap-3" style={rise(2)}>
              <Link
                to="/marketplace"
                className="btn-brand group inline-flex items-center gap-2.5 rounded-full px-7 py-3.5 text-base font-semibold"
              >
                Explore Marketplace
                <ArrowRight
                  className="h-[18px] w-[18px] transition-transform duration-300 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <Link
                to="/collections"
                className="inline-flex items-center rounded-full border border-border px-7 py-3.5 text-base font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary"
              >
                Browse Collections
              </Link>
            </div>

            <ul
              className="hero-rise mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted-foreground"
              style={rise(3)}
            >
              {facts.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>

          {hasSlider && (
            <div className="hero-rise mx-auto w-full max-w-[31rem] lg:mx-0" style={rise(2)}>
              <LotSlider lots={lots} isLoading={isLoadingLots} />
            </div>
          )}
        </div>

        <dl
          className="hero-rise mx-auto mt-20 grid max-w-3xl grid-cols-3 divide-x divide-border/70 border-y border-border/70"
          style={rise(4)}
        >
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col-reverse px-2 py-6 text-center">
              <dt className="mt-1.5 text-xs sm:text-sm text-muted-foreground">{stat.label}</dt>
              <dd className="font-display text-2xl sm:text-3xl md:text-4xl font-semibold tabular-nums text-foreground">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
};

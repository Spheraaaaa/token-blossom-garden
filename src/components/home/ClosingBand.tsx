import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Lot } from "./LotSlider";

// Three pieces laid out like prints dropped on a table: where each one lands
const PRINTS = [
  "right-[19rem] top-24 w-52 -rotate-[8deg]",
  "right-28 top-14 z-10 w-64 rotate-[4deg]",
  "-right-8 top-36 w-52 rotate-[12deg]",
];

interface ClosingBandProps {
  /** Freshly listed pieces the page has already loaded for its first screen */
  lots: Lot[];
}

/** The page's last word: the same two ways in it opened with */
export const ClosingBand = ({ lots }: ClosingBandProps) => {
  const prints = lots.slice(0, PRINTS.length);

  return (
    <div className="container mx-auto px-4 pb-24 pt-20 sm:px-6 md:pb-32 md:pt-28">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card">
        <div className="relative z-20 max-w-2xl px-6 py-14 sm:px-12 md:py-20">
          <h2 className="font-display text-4xl font-bold leading-[1.05] text-foreground md:text-6xl">
            Start with a piece you like.
          </h2>
          <p className="mt-5 max-w-md text-lg text-muted-foreground">
            Open the marketplace, or make an account and start a collection of your own.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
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
              to="/register"
              className="inline-flex items-center rounded-full border border-border px-7 py-3.5 text-base font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary"
            >
              Create an account
            </Link>
          </div>
        </div>

        {prints.length === PRINTS.length && (
          <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-[36rem] lg:block">
            {prints.map((lot, index) => (
              <img
                key={lot.id}
                src={lot.thumbnail}
                alt=""
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className={cn(
                  "absolute aspect-square rounded-xl border border-white/10 object-cover shadow-2xl shadow-black/70",
                  PRINTS[index],
                )}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

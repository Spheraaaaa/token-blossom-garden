import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  /** Tailwind size classes for the mark, e.g. "w-9 h-9" */
  markClassName?: string;
  /** Tailwind classes for the wordmark text */
  textClassName?: string;
  showText?: boolean;
}

// Rounded "P" with a stem that curls into a tail at the bottom-left.
const P_OUTER =
  "M18 6 H29 C37 6 42 12 42 19 C42 26 37 31 29 31 H22 V37 C22 41 19 44 14 45 V10 C14 7.8 15.8 6 18 6 Z";
const P_COUNTER =
  "M22 13 H29 C32 13 34.5 15.5 34.5 18.5 C34.5 21.5 32 24 29 24 H22 Z";

/**
 * PureNFT mark: a flat violet "P" with a darker fold where the stem turns
 * into the tail. The same drawing is in public/favicon.svg.
 */
export const BrandMark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 48 48" className={className} role="img" aria-label="PureNFT">
    <path d={`${P_OUTER} ${P_COUNTER}`} fill="#A78BFA" fillRule="evenodd" />
    <path d="M14 31 H22 V37 C22 41 19 44 14 45 Z" fill="#7C3AED" />
  </svg>
);

export const BrandLogo = ({
  className,
  markClassName = "w-8 h-8 md:w-9 md:h-9",
  textClassName = "text-lg md:text-xl",
  showText = true,
}: BrandLogoProps) => (
  <span className={cn("flex items-center gap-2", className)}>
    <BrandMark className={cn(markClassName, "shrink-0 transition-transform duration-200 group-hover:scale-105")} />
    {showText && (
      <span className={cn("font-display font-bold tracking-tight", textClassName)}>
        <span className="text-foreground">Pure</span>
        <span className="text-primary">NFT</span>
      </span>
    )}
  </span>
);

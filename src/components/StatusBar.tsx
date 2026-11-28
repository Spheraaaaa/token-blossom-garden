import { Link } from "react-router-dom";
import { TokenIcon } from "@/components/icons/TokenIcon";
import { useEthUsdPrice } from "@/hooks/useOpenSeaCollections";
import { cn } from "@/lib/utils";

const links = [
  { to: "/help", label: "Help Center" },
  { to: "/terms", label: "Terms" },
  { to: "/privacy", label: "Privacy" },
];

const LINK = "shrink-0 text-muted-foreground transition-colors hover:text-foreground";

// The state of the market data feed, read off the request that brings the ETH price
const FEED = {
  live: { label: "Live", dot: "bg-emerald-400" },
  connecting: { label: "Connecting", dot: "bg-muted-foreground" },
  offline: { label: "Offline", dot: "bg-rose-400" },
};

const formatUsd = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

/**
 * The site's footer: one line fixed to the bottom of the window, in view on every page
 * however far it is scrolled. On a narrow screen the line scrolls sideways.
 */
export const StatusBar = () => {
  const eth = useEthUsdPrice();
  const feed = eth.price !== undefined ? FEED.live : eth.isPending ? FEED.connecting : FEED.offline;

  return (
    <>
      {/* Takes the bar's place in the page flow, so the end of a page is never hidden behind it */}
      <div className="h-10" aria-hidden="true" />
      <footer className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background">
        {/* A phone's base type is smaller, so the line is set a step larger there */}
        <div className="flex h-10 items-center gap-x-5 overflow-x-auto whitespace-nowrap px-4 text-sm [scrollbar-width:none] sm:px-6 sm:text-xs [&::-webkit-scrollbar]:hidden">
          <div className="flex shrink-0 items-center gap-2 font-medium text-foreground" title="Market data feed">
            <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", feed.dot)} />
            {feed.label}
          </div>


          <nav aria-label="Footer" className="ml-auto flex shrink-0 items-center gap-x-5">
            {links.map((link) => (
              <Link key={link.to} to={link.to} className={LINK}>
                {link.label}
              </Link>
            ))}
          </nav>

          {eth.price !== undefined && (
            <div className="flex shrink-0 items-center gap-1.5 font-medium tabular-nums text-foreground">
              <TokenIcon token="eth" className="h-3.5 w-3.5" title="ETH price" />
              {formatUsd(eth.price)}
            </div>
          )}

          <div className="shrink-0 text-muted-foreground">© {new Date().getFullYear()} PureNFT</div>
        </div>
      </footer>
    </>
  );
};

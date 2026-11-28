import { Link } from "react-router-dom";
import { ShoppingBag } from "lucide-react";

// Sits inside the collection panel, so it has no surface of its own
export const EmptyNFTState = () => {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
        <ShoppingBag className="h-6 w-6 text-primary" aria-hidden="true" />
      </span>

      <h3 className="mt-5 text-lg font-semibold text-foreground">
        You don't have any NFTs yet
      </h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
        NFTs you buy in the marketplace show up here. From this page you can list them for sale and review the bids you get.
      </p>

      <Link
        to="/marketplace"
        className="btn-brand mt-6 inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold"
      >
        <ShoppingBag className="h-4 w-4" aria-hidden="true" />
        Browse marketplace
      </Link>
    </div>
  );
};

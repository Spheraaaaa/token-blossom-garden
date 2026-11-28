import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

/** The way back up one level: from an item to its collection, from a collection to the list */
export const BackLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link
    to={to}
    className="group inline-flex h-9 max-w-full items-center gap-2.5 rounded-full border border-border bg-card py-1 pl-1 pr-4 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
  >
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-foreground transition-colors group-hover:bg-primary/15 group-hover:text-primary">
      <ArrowLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden="true" />
    </span>
    <span className="truncate">{children}</span>
  </Link>
);

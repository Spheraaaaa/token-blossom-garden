import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCollectionTraits } from "@/hooks/useOpenSeaCollections";
import { formatCount } from "@/lib/collectionFormat";
import { impliesListedOnly, type ItemFilters, type ItemSort, type TraitGroup } from "@/lib/opensea";
import { cn } from "@/lib/utils";

// Longer value lists get a search box of their own
const SEARCHABLE_FROM = 10;

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-b border-border px-4 py-4 last:border-0">
    <h3 className="text-sm font-medium text-foreground">{title}</h3>
    <div className="mt-3">{children}</div>
  </section>
);

const INPUT =
  "h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-base tabular-nums text-foreground placeholder:text-muted-foreground focus-visible:border-primary/60 focus-visible:outline-none sm:text-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

const toBound = (text: string) => {
  const value = Number(text);
  return text.trim() !== "" && Number.isFinite(value) && value >= 0 ? value : undefined;
};

interface TraitGroupListProps {
  group: TraitGroup;
  selected?: string;
  onSelect: (value: string | undefined) => void;
}

const TraitGroupList = ({ group, selected, onSelect }: TraitGroupListProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const needle = search.trim().toLowerCase();
  const values = needle ? group.values.filter(({ value }) => value.toLowerCase().includes(needle)) : group.values;
  const panelId = `trait-${group.type.replace(/\W+/g, "-")}`;

  return (
    <div className="border-b border-border/60 last:border-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm"
      >
        <span className="min-w-0">
          <span className="block truncate text-foreground">{group.type}</span>
          {selected && <span className="block truncate text-xs text-primary">{selected}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-muted-foreground">
          {group.values.length}
          <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
        </span>
      </button>

      {open && (
        <div id={panelId} className="pb-3">
          {group.values.length >= SEARCHABLE_FROM && (
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Search ${group.type}`}
              aria-label={`Search ${group.type} values`}
              className={cn(INPUT, "mb-2 h-9")}
            />
          )}
          <ul className="max-h-56 space-y-0.5 overflow-y-auto pr-1">
            {values.map(({ value, count }) => {
              const isSelected = value === selected;
              return (
                <li key={value}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelect(isSelected ? undefined : value)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors",
                      isSelected
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                      <span className="truncate">{value}</span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums">{formatCount(count)}</span>
                  </button>
                </li>
              );
            })}
            {values.length === 0 && <li className="px-2.5 py-1.5 text-sm text-muted-foreground">Nothing matches.</li>}
          </ul>
        </div>
      )}
    </div>
  );
};

interface CollectionFiltersProps {
  slug: string;
  sort: ItemSort;
  filters: ItemFilters;
  onChange: (filters: ItemFilters) => void;
  /** Currency the price bounds are in, when the collection names one */
  currencySymbol?: string;
  className?: string;
}

export const CollectionFilters = ({ slug, sort, filters, onChange, currencySymbol, className }: CollectionFiltersProps) => {
  const traits = useCollectionTraits(slug, true);

  const [minText, setMinText] = useState("");
  const [maxText, setMaxText] = useState("");

  // The fields follow the applied filter, so "Clear all" outside this panel empties them too
  useEffect(() => {
    setMinText(filters.priceMin === undefined ? "" : String(filters.priceMin));
    setMaxText(filters.priceMax === undefined ? "" : String(filters.priceMax));
  }, [filters.priceMin, filters.priceMax]);

  const listedForced = impliesListedOnly(sort, filters);
  const showsListedOnly = filters.listedOnly || listedForced;

  const min = toBound(minText);
  const max = toBound(maxText);
  const rangeIsBackwards = min !== undefined && max !== undefined && min > max;
  const rangeChanged = min !== filters.priceMin || max !== filters.priceMax;

  const applyPrice = (event: FormEvent) => {
    event.preventDefault();
    if (rangeIsBackwards) return;
    onChange({ ...filters, priceMin: min, priceMax: max });
  };

  const selectTrait = (type: string, value: string | undefined) => {
    const next = { ...filters.traits };
    if (value === undefined) delete next[type];
    else next[type] = value;
    onChange({ ...filters, traits: next });
  };

  const statusOptions = [
    { label: "Listed", listedOnly: true, disabled: false },
    { label: "All items", listedOnly: false, disabled: listedForced },
  ];

  return (
    <aside aria-label="Filters" className={cn("rounded-2xl border border-border bg-card", className)}>
      <Section title="Status">
        <div role="group" aria-label="Status" className="flex gap-1 rounded-full border border-border p-1">
          {statusOptions.map((option) => (
            <button
              key={option.label}
              type="button"
              aria-pressed={showsListedOnly === option.listedOnly}
              disabled={option.disabled}
              onClick={() => onChange({ ...filters, listedOnly: option.listedOnly })}
              className={cn(
                "flex-1 rounded-full px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                showsListedOnly === option.listedOnly
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {listedForced && (
          <p className="mt-2 text-xs text-muted-foreground">
            Sorting or filtering by price shows listed items only.
          </p>
        )}
      </Section>

      <Section title={currencySymbol ? `Price, ${currencySymbol}` : "Price"}>
        <form onSubmit={applyPrice} noValidate>
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={minText}
              onChange={(event) => setMinText(event.target.value)}
              placeholder="Min"
              aria-label="Minimum price"
              aria-invalid={rangeIsBackwards}
              className={INPUT}
            />
            <span className="text-muted-foreground" aria-hidden="true">–</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={maxText}
              onChange={(event) => setMaxText(event.target.value)}
              placeholder="Max"
              aria-label="Maximum price"
              aria-invalid={rangeIsBackwards}
              className={INPUT}
            />
          </div>
          {rangeIsBackwards && (
            <p className="mt-2 text-xs text-red-400" role="alert">The minimum is above the maximum.</p>
          )}
          <Button
            type="submit"
            variant="outline"
            disabled={!rangeChanged || rangeIsBackwards}
            className="mt-3 h-9 w-full rounded-full border-border"
          >
            Apply
          </Button>
        </form>
      </Section>

      <Section title="Traits">
        {traits.isPending ? (
          <div className="space-y-3" aria-busy="true">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-5 w-full" />
            ))}
          </div>
        ) : traits.isError ? (
          <div className="text-sm text-muted-foreground">
            <p>We couldn't load the traits.</p>
            <Button variant="outline" className="mt-3 h-9 rounded-full border-border px-4" onClick={() => traits.refetch()}>
              Try again
            </Button>
          </div>
        ) : traits.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">This collection has no traits to filter by.</p>
        ) : (
          <div className="-my-1">
            {traits.data.map((group) => (
              <TraitGroupList
                key={group.type}
                group={group}
                selected={filters.traits[group.type]}
                onSelect={(value) => selectTrait(group.type, value)}
              />
            ))}
          </div>
        )}
      </Section>
    </aside>
  );
};

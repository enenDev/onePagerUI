import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Filter, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MarketRequiredTooltip } from "@/components/ui/market-required-tooltip";
import { SearchableMultiSelect } from "@/components/ui/searchable-multi-select";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import {
  clearFilters,
  clearFilterValue,
  fetchOnePagers,
  toggleFilterValue,
} from "@/redux/landingSlice";
import { unionMarketScopedOptions } from "@/services/metadataApi";
import { getYearOptions } from "@/lib/years";
import {
  clearPersistedFilters,
  loadPersistedFilters,
  savePersistedFilters,
} from "@/lib/homeFilterStorage";
import type {
  FilterKey,
  FilterMetadata,
  FilterOption,
  MarketScopedFilterKey,
} from "@/types/onePager";
import { createEmptyFilters } from "@/types/onePager";

/** `independent: true` → not gated by Market selection (e.g. Year). */
const FILTER_FIELDS: {
  key: FilterKey;
  labelKey:
    | "home.filters.market"
    | "home.filters.channel"
    | "home.filters.businessGroup"
    | "home.filters.retailer"
    | "home.filters.category"
    | "home.filters.campaign"
    | "home.filters.year";
  independent?: boolean;
}[] = [
  { key: "market", labelKey: "home.filters.market" },
  { key: "channel", labelKey: "home.filters.channel" },
  { key: "business_group", labelKey: "home.filters.businessGroup" },
  { key: "retailer", labelKey: "home.filters.retailer" },
  { key: "category", labelKey: "home.filters.category" },
  { key: "campaign", labelKey: "home.filters.campaign" },
  { key: "year", labelKey: "home.filters.year", independent: true },
];

const YEAR_OPTIONS = getYearOptions();

function FilterControl({
  field,
}: {
  field: (typeof FILTER_FIELDS)[number];
}) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const label = t(field.labelKey);
  const { metadata, filters, metadataLoading } = useAppSelector(
    (state) => state.landing,
  );
  const marketSelected = filters.market.length > 0;
  const dependentsDisabled = metadataLoading || !metadata || !marketSelected;
  const showMarketRequiredTooltip =
    !marketSelected && !metadataLoading && Boolean(metadata);
  const options = optionsFor(field.key, metadata, filters.market);
  const selected = filters[field.key];
  const disabled = field.independent
    ? false
    : field.key === "market"
      ? metadataLoading || !metadata
      : dependentsDisabled;

  return (
    <div className="min-w-0 space-y-1">
      <Label className="text-xs font-medium text-foreground">
        {label}
      </Label>
      <MarketRequiredTooltip
        show={
          field.key !== "market" &&
          !field.independent &&
          showMarketRequiredTooltip
        }
      >
        <SearchableMultiSelect
          label={label}
          placeholder={t("home.filters.select")}
          options={options}
          selected={selected}
          disabled={disabled}
          onToggle={(value) =>
            dispatch(toggleFilterValue({ key: field.key, value }))
          }
          onClear={() => dispatch(clearFilterValue({ key: field.key }))}
        />
      </MarketRequiredTooltip>
    </div>
  );
}

function countFilledFilters(filters: Record<FilterKey, string[]>): number {
  return FILTER_FIELDS.filter((field) => filters[field.key].length > 0).length;
}

function optionsFor(
  key: FilterKey,
  metadata: FilterMetadata | null,
  markets: string[],
): FilterOption[] {
  if (key === "year") return YEAR_OPTIONS;
  if (!metadata) return [];
  if (key === "market") return metadata.market;
  if (markets.length === 0) return [];
  return unionMarketScopedOptions(
    metadata,
    markets,
    key as MarketScopedFilterKey,
  );
}

export function FilterBar() {
  const dispatch = useAppDispatch();
  const { filters, listLoading } = useAppSelector((state) => state.landing);

  const { t } = useTranslation();
  const [sheetOpen, setSheetOpen] = useState(false);
  // Count only filters already sent to the list. Picking values updates the
  // dropdowns immediately, and the badge waits for Submit or Clear all.
  const [appliedCount, setAppliedCount] = useState(() =>
    countFilledFilters(loadPersistedFilters() ?? createEmptyFilters()),
  );

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const closeSheet = () => {
      if (media.matches) setSheetOpen(false);
    };
    media.addEventListener("change", closeSheet);
    return () => media.removeEventListener("change", closeSheet);
  }, []);

  const handleSubmit = () => {
    // TODO: Replace submit with real FastAPI search.
    // Temporary: dispatch(fetchOnePagers) → submitOnePagerSearch mock, which
    // builds array-only body via toOnePagerSearchPayload.
    // Next: POST /api/one-pagers/search with JSON:
    // { market: string[], retailer: string[], channel: string[],
    //   category: string[], campaign: string[] }
    // (OR within key, AND across keys; [] = no constraint).
    // Keep stable: FilterPayload / toOnePagerSearchPayload, Submit UX,
    // Redux filters state, OnePagerListItem[] response.
    // Persist the applied filters so they survive reload / return to Home.
    savePersistedFilters(filters);
    setAppliedCount(countFilledFilters(filters));
    void dispatch(fetchOnePagers(filters));
  };

  const handleClear = () => {
    // TODO: Clear still goes through the mock list API after resetting local state.
    // Temporary: clearFilters() resets Redux multi-select arrays; then
    // fetchOnePagers(createEmptyFilters()) reloads the unfiltered mock list.
    // Next: same FastAPI search endpoint with empty arrays (or omit filters);
    // optionally skip refetch if product prefers client-only clear until Submit.
    // Keep stable: createEmptyFilters() / empty multi-select UI, Clear all label,
    // and that all five filter keys reset together.
    // Drop the persisted selection so a reload starts clean too.
    clearPersistedFilters();
    setAppliedCount(0);
    dispatch(clearFilters());
    void dispatch(fetchOnePagers(createEmptyFilters()));
  };

  const submitAndClose = () => {
    handleSubmit();
    setSheetOpen(false);
  };

  const clearAndClose = () => {
    handleClear();
    setSheetOpen(false);
  };

  return (
    <>
      <div className="hidden w-full items-end gap-2 rounded-lg border border-border bg-white/80 px-3 pt-1.5 pb-2.5 lg:flex">
        <div className="flex min-w-0 flex-1 items-end gap-2">
          {FILTER_FIELDS.map((field) => (
            <div key={field.key} className="min-w-0 flex-1">
              <FilterControl field={field} />
            </div>
          ))}
        </div>

        <FilterActions
          listLoading={listLoading}
          onSubmit={handleSubmit}
          onClear={handleClear}
        />
      </div>

      <div className="lg:hidden">
        <Button
          type="button"
          variant="outline"
          onClick={() => setSheetOpen(true)}
          className="h-9 cursor-pointer gap-1.5 rounded-lg border-primary px-4 text-primary hover:bg-accent hover:text-primary"
        >
          <Filter className="size-4" aria-hidden />
          {appliedCount > 0
            ? t("home.filters.filtersCount", { count: appliedCount })
            : t("home.filters.filters")}
        </Button>
        <FilterSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
        >
          <h2 className="text-base font-semibold text-foreground">
            {t("home.filters.filters")}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {FILTER_FIELDS.map((field) => (
              <FilterControl key={field.key} field={field} />
            ))}
          </div>
          <FilterActions
            listLoading={listLoading}
            onSubmit={submitAndClose}
            onClear={clearAndClose}
          />
        </FilterSheet>
      </div>
    </>
  );
}

function FilterActions({
  listLoading,
  onSubmit,
  onClear,
}: {
  listLoading: boolean;
  onSubmit: () => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
      <Button
        type="button"
        onClick={onSubmit}
        disabled={listLoading}
        className="h-9 cursor-pointer rounded-full bg-primary px-5 text-primary-foreground"
      >
        {t("home.filters.submit")}
      </Button>
      <Button
        type="button"
        variant="ghost"
        onClick={onClear}
        disabled={listLoading}
        className="h-9 cursor-pointer rounded-full bg-brand-soft px-3 text-primary hover:bg-brand-soft-hover hover:text-primary"
      >
        {t("home.filters.clearAll")}
      </Button>
    </div>
  );
}

function FilterSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label={t("home.filters.close")}
        className="absolute inset-0 bg-black/10"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("home.filters.filters")}
        className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col overflow-hidden rounded-t-xl bg-white shadow-lg ring-1 ring-foreground/10"
      >
        <div className="flex shrink-0 justify-end p-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            className="size-11"
            aria-label={t("home.filters.close")}
          >
            <X />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

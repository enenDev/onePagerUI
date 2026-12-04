import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Filter, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MarketRequiredTooltip } from "@/components/ui/market-required-tooltip";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { fetchMetadata } from "@/redux/landingSlice";
import { unionMarketScopedOptions } from "@/services/metadataApi";
import { submitOnePagerSearch } from "@/services/onePagerApi";
import {
  createEmptyFilters,
  type FilterOption,
  type MarketScopedFilterKey,
  type OnePagerListItem,
  type OnePagerStatus,
} from "@/types/onePager";
import { getYearOptions } from "@/lib/years";
import { cn } from "@/lib/utils";

type ImportFilterKey =
  | "market"
  | "channel"
  | "business_group"
  | "category"
  | "campaign"
  | "year";

type ImportFilters = Record<ImportFilterKey, string>;

const EMPTY_FILTERS: ImportFilters = {
  market: "",
  channel: "",
  business_group: "",
  category: "",
  campaign: "",
  year: "",
};

const DEPENDENT_FILTER_KEYS = [
  "channel",
  "business_group",
  "category",
  "campaign",
] as const satisfies ReadonlyArray<Exclude<ImportFilterKey, "market" | "year">>;

const IMPORT_FILTER_FIELDS: {
  key: ImportFilterKey;
  label: string;
  independent?: boolean;
}[] = [
  { key: "market", label: "Market" },
  { key: "channel", label: "Channel" },
  { key: "business_group", label: "Business Group" },
  { key: "category", label: "Category" },
  { key: "campaign", label: "Campaign" },
  { key: "year", label: "Year", independent: true },
];

const YEAR_OPTIONS = getYearOptions();

type ImportFromNationalPickerProps = {
  onSubmit: (item: OnePagerListItem) => void;
};

function statusLabel(status: OnePagerStatus) {
  if (status === "PUBLISHED") return "Active";
  if (status === "ARCHIVED") return "Archive";
  if (status === "DELETED") return "Deleted";
  return "Draft";
}

function statusBadgeClass(status: OnePagerStatus) {
  if (status === "PUBLISHED") return "bg-emerald-100 text-emerald-800";
  if (status === "ARCHIVED") return "bg-orange-100 text-orange-800";
  if (status === "DELETED") return "bg-rose-100 text-rose-800";
  return "bg-slate-100 text-slate-700";
}

function matchesImportFilters(item: OnePagerListItem, filters: ImportFilters) {
  if (filters.market && item.market !== filters.market) return false;
  if (filters.channel && item.channel !== filters.channel) return false;
  if (
    filters.business_group &&
    (item.business_group ?? "") !== filters.business_group
  ) {
    return false;
  }
  if (filters.category && item.category !== filters.category) return false;
  if (filters.campaign && item.campaign_focus !== filters.campaign) {
    return false;
  }
  if (filters.year && (item.year ?? "") !== filters.year) return false;
  return true;
}

export function ImportFromNationalPicker({
  onSubmit,
}: ImportFromNationalPickerProps) {
  const dispatch = useAppDispatch();
  const isFoodUser = useAppSelector(
    (state) => state.user.currentUser.isFoodUser,
  );
  const filterMetadata = useAppSelector((state) => state.landing.metadata);
  const metadataLoading = useAppSelector(
    (state) => state.landing.metadataLoading,
  );
  const [items, setItems] = useState<OnePagerListItem[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [filters, setFilters] = useState<ImportFilters>(EMPTY_FILTERS);
  const [filterResetKey, setFilterResetKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const marketSelected = Boolean(filters.market);
  const dependentsDisabled =
    metadataLoading || !filterMetadata || !marketSelected;
  const showMarketRequiredTooltip =
    !marketSelected && !metadataLoading && Boolean(filterMetadata);
  const appliedCount = IMPORT_FILTER_FIELDS.filter((field) =>
    Boolean(filters[field.key]),
  ).length;

  useEffect(() => {
    if (filterMetadata) return;
    void dispatch(fetchMetadata());
  }, [dispatch, filterMetadata]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const closeSheet = () => {
      if (media.matches) setSheetOpen(false);
    };
    media.addEventListener("change", closeSheet);
    return () => media.removeEventListener("change", closeSheet);
  }, []);

  useEffect(() => {
    // TODO: Import list still uses submitOnePagerSearch(createEmptyFilters()) —
    // the same POST as Home — but the response lives in this picker's local
    // state, not Redux landing.items / listLoading. That keeps Home cards and
    // applied Home filters unchanged while the popup is open.
    // Next: FastAPI national list for import, e.g.
    // GET /api/one-pagers/search?pager_type=national excluding drafts.
    // Popup filters stay client-side on this local list (do not re-fetch).
    // Market + Channel / Business Group / Category / Campaign reuse
    // landing.metadata (getMetadata); Year uses getYearOptions(). Retailer is
    // omitted — national records have no retailer. Keep OnePagerListItem +
    // pager_id / pager_type / status shape stable.
    let cancelled = false;

    const loadImportList = async () => {
      setListLoading(true);
      setListError(null);
      try {
        const pagers = await submitOnePagerSearch(
          createEmptyFilters(),
          isFoodUser,
        );
        if (!cancelled) {
          setItems(pagers);
        }
      } catch {
        if (!cancelled) {
          setListError("Could not load national one-pagers.");
        }
      } finally {
        if (!cancelled) {
          setListLoading(false);
        }
      }
    };

    void loadImportList();
    return () => {
      cancelled = true;
    };
  }, [isFoodUser]);

  const nationalItems = useMemo(
    () =>
      items.filter(
        (item) => item.pager_type === "national" && item.status !== "DRAFT",
      ),
    [items],
  );

  const visibleItems = useMemo(
    () => nationalItems.filter((item) => matchesImportFilters(item, filters)),
    [nationalItems, filters],
  );

  const selectedItem =
    nationalItems.find((item) => item.pager_id === selectedId) ?? null;
  const selectedVisible = visibleItems.some(
    (item) => item.pager_id === selectedId,
  );

  const optionsFor = (key: ImportFilterKey): FilterOption[] => {
    if (key === "year") return YEAR_OPTIONS;
    if (!filterMetadata) return [];
    if (key === "market") return filterMetadata.market;
    if (!marketSelected) return [];
    return unionMarketScopedOptions(
      filterMetadata,
      [filters.market],
      key as MarketScopedFilterKey,
    );
  };

  const patchFilter = (key: ImportFilterKey, value: string) => {
    setFilters((current) => {
      const next = { ...current, [key]: value };
      if (key === "market") {
        for (const dependent of DEPENDENT_FILTER_KEYS) {
          next[dependent] = "";
        }
      }
      return next;
    });
    if (key === "market") {
      setFilterResetKey((resetKey) => resetKey + 1);
    }
  };

  const clearFilters = () => {
    setFilters({ ...EMPTY_FILTERS });
    setFilterResetKey((key) => key + 1);
  };

  const clearAndClose = () => {
    clearFilters();
    setSheetOpen(false);
  };

  const filterControls = (labeled: boolean) =>
    IMPORT_FILTER_FIELDS.map((field) => {
      const disabled = field.independent
        ? false
        : field.key === "market"
          ? metadataLoading || !filterMetadata
          : dependentsDisabled;

      return (
        <div
          key={field.key}
          className={labeled ? "min-w-0 space-y-1" : "min-w-0 lg:w-0 lg:flex-1"}
        >
          {labeled ? (
            <Label className="text-xs font-medium text-foreground">
              {field.label}
            </Label>
          ) : null}
          <MarketRequiredTooltip
            show={
              field.key !== "market" &&
              !field.independent &&
              showMarketRequiredTooltip
            }
          >
            <PillSelect
              key={`${field.key}-${filterResetKey}`}
              placeholder={labeled ? "Select" : field.label}
              searchLabel={field.label}
              value={filters[field.key]}
              options={optionsFor(field.key)}
              disabled={disabled}
              onChange={(value) => patchFilter(field.key, value)}
              contentClassName={labeled ? "z-[70]" : undefined}
            />
          </MarketRequiredTooltip>
        </div>
      );
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="hidden items-center gap-2 lg:flex">
        <span className="shrink-0 text-sm font-semibold text-foreground">
          Filters
        </span>

        <div className="flex min-w-0 flex-1 items-center gap-2">
          {filterControls(false)}
        </div>

        <button
          type="button"
          className="shrink-0 cursor-pointer text-sm font-medium text-primary hover:underline"
          onClick={clearFilters}
        >
          Clear all
        </button>
      </div>

      <div className="flex justify-end max-sm:hidden lg:hidden">
        <Button
          type="button"
          variant="outline"
          onClick={() => setSheetOpen(true)}
          className="h-9 cursor-pointer rounded-lg border-primary px-4 text-primary hover:bg-accent hover:text-primary"
        >
          {appliedCount > 0 ? `Filters (${appliedCount})` : "Filters"}
        </Button>
      </div>
      <ImportFilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)}>
          <h2 className="text-base font-semibold text-foreground">Filters</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {filterControls(true)}
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              onClick={clearAndClose}
              className="h-9 cursor-pointer rounded-full bg-brand-soft px-3 text-primary hover:bg-brand-soft-hover hover:text-primary"
            >
              Clear all
            </Button>
          </div>
        </ImportFilterSheet>

      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <Label className="min-w-0 text-sm font-medium text-foreground">
            Select to Import National One-Pager{" "}
            <span className="text-destructive">*</span>
          </Label>
          <Button
            type="button"
            variant="outline"
            onClick={() => setSheetOpen(true)}
            aria-label={
              appliedCount > 0 ? `Filters (${appliedCount})` : "Filters"
            }
            className="relative size-9 shrink-0 cursor-pointer rounded-lg border-primary p-0 text-primary hover:bg-accent hover:text-primary sm:hidden"
          >
            <Filter className="size-4" aria-hidden />
            {appliedCount > 0 ? (
              <span
                aria-hidden
                className="absolute -top-1.5 -right-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground"
              >
                {appliedCount}
              </span>
            ) : null}
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
          {listLoading ? (
            <p className="px-3 py-6 text-sm text-muted-foreground">
              Loading national one-pagers…
            </p>
          ) : listError ? (
            <p className="px-3 py-6 text-sm text-destructive">{listError}</p>
          ) : visibleItems.length === 0 ? (
            <p className="px-3 py-6 text-sm text-muted-foreground">
              No national one-pagers match these filters.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {visibleItems.map((item) => {
                const selected = item.pager_id === selectedId;
                return (
                  <li key={item.pager_id}>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-3 text-left transition-colors",
                        selected ? "bg-accent" : "bg-white hover:bg-muted/60",
                      )}
                      onClick={() => setSelectedId(item.pager_id)}
                    >
                      <span
                        title={item.title}
                        className="min-w-0 flex-1 overflow-x-auto text-sm whitespace-nowrap text-foreground sm:overflow-hidden sm:text-ellipsis"
                      >
                        {item.title}
                      </span>
                      <Badge
                        variant="secondary"
                        className={cn(
                          "shrink-0 rounded-full hover:bg-inherit",
                          statusBadgeClass(item.status),
                        )}
                      >
                        {statusLabel(item.status)}
                      </Badge>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button
          type="button"
          className="h-9 w-full cursor-pointer rounded-full px-5 sm:w-auto"
          disabled={!selectedItem || !selectedVisible}
          onClick={() => {
            if (selectedItem && selectedVisible) {
              onSubmit(selectedItem);
            }
          }}
        >
          Submit
        </Button>
      </div>
    </div>
  );
}

function ImportFilterSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div data-import-filter-sheet="" className="fixed inset-0 z-20">
      <button
        type="button"
        aria-label="Close filters"
        className="absolute inset-0 bg-black/10"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filters"
        className="absolute inset-x-0 bottom-0 flex max-h-[85%] flex-col overflow-hidden rounded-t-xl bg-white shadow-lg ring-1 ring-foreground/10"
      >
        <div className="flex shrink-0 justify-end p-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            className="size-11"
            aria-label="Close filters"
          >
            <X />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
          {children}
        </div>
      </div>
    </div>
  );
}

function PillSelect({
  placeholder,
  searchLabel,
  value,
  options,
  onChange,
  disabled = false,
  contentClassName,
}: {
  placeholder: string;
  searchLabel?: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  contentClassName?: string;
}) {
  return (
    <SearchableSelect
      options={options}
      value={value}
      onValueChange={onChange}
      placeholder={placeholder}
      searchPlaceholder={`Search ${searchLabel ?? placeholder}…`}
      disabled={disabled}
      contentClassName={contentClassName}
      className="h-8 min-w-0 w-full cursor-pointer overflow-hidden bg-white px-3"
    />
  );
}

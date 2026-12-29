import { useLayoutEffect, useRef, useState } from "react";
import { Circle } from "lucide-react";

import { formatCount } from "@/components/user-adoption/formatMetric";
import { PillTabs } from "@/components/user-adoption/PillTabs";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  CoverageMarketBlock,
  CoverageResponse,
  MarketRateRow,
} from "@/services/adoptionDashboardApi";

type CoverageRole = "General" | "CSP" | "CBD";

const COVERAGE_ROLES: CoverageRole[] = ["General", "CSP", "CBD"];

type CoverageGridProps = {
  data: CoverageResponse;
  loading: boolean;
  /** Market dropdown order. Tabs follow this list. */
  marketOrder: string[];
  /** Per-market onboarded General, CSP, and CBD counts from onboarding. */
  onboardedByMarket: MarketRateRow[];
};

function marketRoleCount(
  onboardedByMarket: MarketRateRow[],
  market: string | undefined,
  role: CoverageRole,
) {
  if (!market) return formatCount(0);
  const target = market.trim().toLowerCase();
  const row = onboardedByMarket.find(
    (item) => item.market.trim().toLowerCase() === target,
  );
  const counts = row?.onboardedByRole;
  const count =
    role === "General"
      ? counts?.general
      : role === "CSP"
        ? counts?.csp
        : counts?.cbd;
  return formatCount(count ?? 0);
}

function categoryCoverage(block: CoverageMarketBlock) {
  const columns = new Set<string>();
  for (const group of block.business_groups) {
    for (const category of group.categories) {
      columns.add(`${group.business_group}\u0000${category}`);
    }
  }
  const published = new Set<string>();
  for (const cell of block.filled_cells) {
    const key = `${cell.business_group}\u0000${cell.category}`;
    if (columns.has(key)) published.add(key);
  }
  return { published: published.size, total: columns.size };
}

function marketsInDropdownOrder(
  blocks: CoverageMarketBlock[],
  marketOrder: string[],
) {
  if (marketOrder.length === 0) return blocks;
  const rank = new Map(marketOrder.map((name, index) => [name, index]));
  return [...blocks].sort((left, right) => {
    const leftRank = rank.get(left.market);
    const rightRank = rank.get(right.market);
    if (leftRank === undefined && rightRank === undefined) return 0;
    if (leftRank === undefined) return 1;
    if (rightRank === undefined) return -1;
    return leftRank - rightRank;
  });
}

function cellKey(
  channel: string,
  row: string,
  businessGroup: string,
  category: string,
) {
  return `${channel}\u0000${row}\u0000${businessGroup}\u0000${category}`;
}

// function unmappedLabel(count: number) {
//   if (count === 1) return "1 published one-pager is not on this grid.";
//   return `${count} published one-pagers are not on this grid.`;
// }

const cellBorder = "border-r border-b border-slate-200";
const labelHeaderColor = "#004f9e";
const nationalFillColor = "#004f9e";
const retailerFillColor = "#ec4b00";
const stripeColor = "#ebebeb";
const groupHeaderColor: Record<string, string> = {
  "beauty & wellbeing": "#8652df",
  "personal care": "var(--primary)",
  "home care": "#119511",
  foods: "#ec4b00",
};

function headerColor(businessGroup: string) {
  return groupHeaderColor[businessGroup.trim().toLowerCase()];
}

function CoverageYearSelect({
  years,
  value,
  onChange,
}: {
  years: string[];
  value: string;
  onChange: (year: string) => void;
}) {
  return (
    <div className="flex w-full items-center gap-2 sm:w-auto">
      <Label
        htmlFor="coverage-year"
        className="shrink-0 text-xs font-medium text-foreground"
      >
        Year
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id="coverage-year"
          className="h-9 min-w-28 flex-1 bg-white sm:flex-none"
        >
          <SelectValue placeholder="Year" />
        </SelectTrigger>
        <SelectContent>
          {years.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function CoverageLegend() {
  return (
    <ul className="shrink-0 space-y-0.5 text-sm text-slate-700">
      <li className="flex items-center gap-1.5">
        <span
          className="inline-block size-3.5 shrink-0 rounded-[2px]"
          style={{ backgroundColor: nationalFillColor }}
          aria-hidden
        />
        Channel-level one-pager
      </li>
      <li className="flex items-center gap-1.5">
        <span
          className="inline-block size-3.5 shrink-0 rounded-[2px]"
          style={{ backgroundColor: retailerFillColor }}
          aria-hidden
        />
        Retailer+channel level one-pager
      </li>
      <li className="flex items-center gap-1.5">
        <span
          className="inline-block size-3.5 shrink-0 rounded-[2px] border border-slate-300 bg-white"
          aria-hidden
        />
        Blank: No coverage indicated
      </li>
    </ul>
  );
}

function MarketGrid({
  block,
  onboardedByMarket,
}: {
  block: CoverageMarketBlock;
  onboardedByMarket: MarketRateRow[];
}) {
  const channelHeaderRef = useRef<HTMLTableCellElement>(null);
  const headerRowRef = useRef<HTMLTableRowElement>(null);
  const [channelWidth, setChannelWidth] = useState(0);
  const [headerRowHeight, setHeaderRowHeight] = useState(0);

  const filled = new Map(
    block.filled_cells.map((cell) => [
      cellKey(cell.channel, cell.row, cell.business_group, cell.category),
      cell.count,
    ]),
  );

  useLayoutEffect(() => {
    const measure = () => {
      setChannelWidth(channelHeaderRef.current?.offsetWidth ?? 0);
      setHeaderRowHeight(headerRowRef.current?.offsetHeight ?? 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (channelHeaderRef.current) observer.observe(channelHeaderRef.current);
    if (headerRowRef.current) observer.observe(headerRowRef.current);
    return () => observer.disconnect();
  }, [block]);

  const bodyRows = block.channels.flatMap((channel) =>
    channel.rows.map((row, rowIndex) => ({ channel, row, rowIndex })),
  );
  const coverage = categoryCoverage(block);
  const inGridCount = block.filled_cells.reduce(
    (total, cell) => total + cell.count,
    0,
  );

  return (
    <section className="max-w-full overflow-hidden rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {COVERAGE_ROLES.map((role) => (
              <span
                key={role}
                className="inline-flex items-center rounded-md bg-[#f5f5f5] px-2 py-0.5 text-sm text-slate-700"
              >
                {role}: {marketRoleCount(onboardedByMarket, block.market, role)}
              </span>
            ))}
          </div>
          <p className="mt-2 text-sm flex items-center text-slate-700">
            <Circle size={6} className="mr-2" />
            Total number of one pagers published:{" "}
            {formatCount(block.published_count)}
          </p>
          <p className="mt-2 text-sm flex items-center text-slate-700">
            <Circle size={6} className="mr-2" />
            Total number of one pagers in the grid: {formatCount(inGridCount)}
          </p>
          <p className="mt-1 flex items-center text-sm text-slate-700">
            <Circle size={6} className="mr-2" />
            BU Coverage (categories): {formatCount(coverage.published)} vs{" "}
            {formatCount(coverage.total)}
          </p>
          {/*
          {block.unmapped_count > 0 ? (
            <p className="mt-1 text-sm text-slate-500">
              {unmappedLabel(block.unmapped_count)}
            </p>
          ) : null}
          */}
        </div>
        <CoverageLegend />
      </div>
      <div className="mt-4 max-h-[calc(100vh-16rem)] w-full max-w-full overflow-auto">
        <table className="w-full border-separate border-spacing-0 text-left text-xs">
          <thead>
            <tr ref={headerRowRef}>
              <th
                className={`sticky top-0 left-0 z-30 border-t border-l text-white ${cellBorder}`}
                style={{ backgroundColor: labelHeaderColor }}
              />
              <th
                className={`sticky top-0 z-30 border-t text-white ${cellBorder}`}
                style={{
                  left: channelWidth,
                  backgroundColor: labelHeaderColor,
                }}
              />
              {block.business_groups.map((group) => {
                const color = headerColor(group.business_group);
                return (
                  <th
                    key={group.business_group}
                    colSpan={group.categories.length}
                    className={`sticky top-0 z-20 border-t px-2 py-1 text-center font-semibold whitespace-nowrap ${color ? "text-white" : "text-slate-700"} ${cellBorder}`}
                    style={{ backgroundColor: color ?? "#f8fafc" }}
                  >
                    {group.business_group}
                  </th>
                );
              })}
            </tr>
            <tr>
              <th
                ref={channelHeaderRef}
                className={`sticky left-0 z-30 border-l px-2 py-1 font-semibold whitespace-nowrap text-white ${cellBorder}`}
                style={{
                  top: headerRowHeight,
                  backgroundColor: labelHeaderColor,
                }}
              >
                Channel
              </th>
              <th
                className={`sticky z-30 px-2 py-1 font-semibold whitespace-nowrap text-white ${cellBorder}`}
                style={{
                  left: channelWidth,
                  top: headerRowHeight,
                  backgroundColor: labelHeaderColor,
                }}
              >
                National/Retailer
              </th>
              {block.business_groups.flatMap((group) =>
                group.categories.map((category) => (
                  <th
                    key={`${group.business_group}\u0000${category}`}
                    className={`sticky z-20 bg-[#e0e0e0] px-2 py-1 text-center font-medium whitespace-nowrap text-slate-800 ${cellBorder}`}
                    style={{ top: headerRowHeight }}
                  >
                    {category}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {bodyRows.map(({ channel, row, rowIndex }, index) => {
              const rowColor = index % 2 === 1 ? stripeColor : "#ffffff";
              return (
                <tr key={`${channel.channel}\u0000${row}`}>
                  {rowIndex === 0 ? (
                    <th
                      rowSpan={channel.rows.length}
                      className={`sticky left-0 z-10 border-l bg-white px-2 py-1 align-middle font-semibold whitespace-nowrap text-slate-800 ${cellBorder}`}
                    >
                      {channel.channel}
                    </th>
                  ) : null}
                  <th
                    className={`sticky z-10 px-2 py-1 font-medium whitespace-nowrap text-slate-700 ${cellBorder}`}
                    style={{ left: channelWidth, backgroundColor: rowColor }}
                  >
                    {row}
                  </th>
                  {block.business_groups.flatMap((group) =>
                    group.categories.map((category) => {
                      const count =
                        filled.get(
                          cellKey(
                            channel.channel,
                            row,
                            group.business_group,
                            category,
                          ),
                        ) ?? 0;
                      const published = count > 0;
                      const isNational =
                        row.trim().toLowerCase() === "national";
                      const fillColor = published
                        ? isNational
                          ? nationalFillColor
                          : retailerFillColor
                        : rowColor;
                      return (
                        <td
                          key={`${channel.channel}\u0000${row}\u0000${group.business_group}\u0000${category}`}
                          className={`h-6 text-center align-middle text-[10px] font-semibold text-white ${cellBorder}`}
                          style={{ backgroundColor: fillColor }}
                          aria-label={
                            published
                              ? `${
                                  isNational
                                    ? "Channel-level one-pager"
                                    : "Retailer+channel level one-pager"
                                }: ${count}`
                              : undefined
                          }
                        >
                          {published ? count : null}
                        </td>
                      );
                    }),
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function defaultCoverageYear(years: string[]) {
  const currentYear = String(new Date().getFullYear());
  if (years.includes(currentYear)) return currentYear;
  return years[0] ?? "";
}

export function CoverageGrid({
  data,
  loading,
  marketOrder,
  onboardedByMarket,
}: CoverageGridProps) {
  const [market, setMarket] = useState("");
  const [year, setYear] = useState("");
  const years = data.years;
  const selectedYear = years.includes(year) ? year : defaultCoverageYear(years);
  const yearBlock = selectedYear ? data.by_year[selectedYear] : undefined;
  const blocks = marketsInDropdownOrder(
    yearBlock?.by_market ?? [],
    marketOrder,
  );
  const selected = blocks.find((block) => block.market === market) ?? blocks[0];
  const showYear = !loading && years.length > 0;
  const showMarkets = !loading && blocks.length > 0 && Boolean(selected);

  return (
    <div className="grid min-w-0 gap-2">
      {showYear || showMarkets ? (
        <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="sm:justify-self-start">
            {showYear ? (
              <CoverageYearSelect
                years={years}
                value={selectedYear}
                onChange={setYear}
              />
            ) : null}
          </div>
          {showMarkets && selected ? (
            <PillTabs
              tabs={blocks.map((block) => ({
                id: block.market,
                label: block.market,
              }))}
              value={selected.market}
              onChange={setMarket}
            />
          ) : (
            <div />
          )}
          <div className="hidden sm:block" />
        </div>
      ) : null}
      {loading ? (
        <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
          <div className="h-4 w-40 rounded bg-slate-100" />
          <div className="mt-4 h-28 rounded bg-slate-50" />
        </section>
      ) : blocks.length === 0 || !selected ? (
        <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold tracking-wide text-[#004f9e] uppercase">
            Published coverage
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            No coverage for the selected markets and dates.
          </p>
        </section>
      ) : (
        <MarketGrid
          key={`${selectedYear}\u0000${selected.market}`}
          block={selected}
          onboardedByMarket={onboardedByMarket}
        />
      )}
    </div>
  );
}

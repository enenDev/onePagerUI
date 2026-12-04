import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";

import { getMetadata, unionMarketScopedOptions } from "@/services/metadataApi";
import {
  deleteOnePager as deleteOnePagerRequest,
  archiveOnePager as archiveOnePagerRequest,
  restoreOnePager as restoreOnePagerRequest,
  submitOnePagerSearch,
  updateOnePagerStatus as updateOnePagerRequest,
} from "@/services/onePagerApi";
import type { RootState } from "@/redux/store";
import {
  createEmptyFilters,
  type FilterKey,
  type FilterMetadata,
  type FilterOption,
  type FilterPayload,
  type MarketScopedFilterKey,
  type OnePagerListItem,
  type OnePagerStatus,
  type ScopeTab,
  type StatusTab,
} from "@/types/onePager";

const DEPENDENT_FILTER_KEYS = [
  "retailer",
  "channel",
  "category",
  "campaign",
  "business_group",
] as const satisfies ReadonlyArray<MarketScopedFilterKey>;

interface LandingState {
  metadata: FilterMetadata | null;
  filters: FilterPayload;
  items: OnePagerListItem[];
  statusTab: StatusTab;
  scopeTab: ScopeTab;
  metadataLoading: boolean;
  listLoading: boolean;
  error: string | null;
}

const initialState: LandingState = {
  metadata: null,
  filters: createEmptyFilters(),
  items: [],
  statusTab: "active",
  scopeTab: "my",
  metadataLoading: false,
  listLoading: false,
  error: null,
};
export interface PagerUpdateArgs {
  pagerId: string;
  user: string;
}
export const fetchMetadata = createAsyncThunk(
  "landing/fetchMetadata",
  async (_, { getState }) =>
    getMetadata((getState() as RootState).user.currentUser.isFoodUser),
);

export const fetchOnePagers = createAsyncThunk(
  "landing/fetchOnePagers",
  async (filters: FilterPayload, { getState }) =>
    submitOnePagerSearch(
      filters,
      (getState() as RootState).user.currentUser.isFoodUser,
    ),
);

/**
 * Mock delete → remove from landing.items on success.
 * TODO: Swap deleteOnePagerRequest for real DELETE; keep pager_id arg and
 * fulfilled removal from landing.items (or refetch list if product prefers).
 */
export const deleteOnePager = createAsyncThunk(
  "landing/deleteOnePager",
  async (args: PagerUpdateArgs) => {
    const result = await deleteOnePagerRequest(args.pagerId, args.user);
    if (!result.ok) {
      throw new Error(result.error);
    }
    return result.pager_id;
  },
);

export const updateOnePagerStatus = createAsyncThunk(
  "landing/updateOnePagerStatus",
  async (args: { pagerId: string; updatedBy: string; newStatus: string }) => {
    const result = await updateOnePagerRequest(
      args.pagerId,
      args.updatedBy,
      args.newStatus,
    );
    if (!result.ok) {
      throw new Error(result.error);
    }
    return result.pager_id;
  },
);
/**
 * Mock archive → set item status ARCHIVED in landing.items.
 * TODO: Swap for POST /api/one-pagers/:id/archive; keep status patch or refetch.
 */
export const archiveOnePager = createAsyncThunk(
  "landing/archiveOnePager",
  async (args: PagerUpdateArgs) => {
    const result = await archiveOnePagerRequest(args);
    if (!result.ok) {
      throw new Error(result.error);
    }
    return { pager_id: result.pager_id, status: result.status };
  },
);

/**
 * Mock restore → set item status DRAFT in landing.items.
 * TODO: Swap for POST /api/one-pagers/:id/restore; keep status patch or refetch.
 */
export const restoreOnePager = createAsyncThunk(
  "landing/restoreOnePager",
  async (args: PagerUpdateArgs) => {
    const result = await restoreOnePagerRequest(args);
    if (!result.ok) {
      throw new Error(result.error);
    }
    return { pager_id: result.pager_id, status: result.status };
  },
);

/** When markets change: clear dependents if empty; else drop values not in the union. */
function syncDependentFilters(state: LandingState) {
  const markets = state.filters.market;
  if (markets.length === 0) {
    // Clear market-dependent filters; Year is independent and stays.
    state.filters.retailer = [];
    state.filters.channel = [];
    state.filters.category = [];
    state.filters.campaign = [];
    state.filters.business_group = [];
    return;
  }

  if (!state.metadata) return;

  for (const key of DEPENDENT_FILTER_KEYS) {
    const allowed = new Set(
      unionMarketScopedOptions(state.metadata, markets, key).map(
        (option) => option.value,
      ),
    );
    state.filters[key] = state.filters[key].filter((value) =>
      allowed.has(value),
    );
  }
}

const landingSlice = createSlice({
  name: "landing",
  initialState,
  reducers: {
    toggleFilterValue(
      state,
      action: PayloadAction<{ key: FilterKey; value: string }>,
    ) {
      const { key, value } = action.payload;
      const current = state.filters[key];
      state.filters[key] = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];

      if (key === "market") {
        syncDependentFilters(state);
      }
    },
    clearFilters(state) {
      // Fresh arrays so Clear all always resets UI selection state.
      state.filters = createEmptyFilters();
    },
    /** Clear a single filter's selection (per-filter X). */
    clearFilterValue(state, action: PayloadAction<{ key: FilterKey }>) {
      const { key } = action.payload;
      state.filters[key] = [];

      // Clearing Market cascades: dependent filters must reset too.
      if (key === "market") {
        syncDependentFilters(state);
      }
    },
    /**
     * Hydrate the whole filter set at once (e.g. restoring from sessionStorage
     * on Home mount). Prunes market-dependent values immediately when metadata
     * is already loaded; otherwise fetchMetadata.fulfilled re-prunes on arrival.
     */
    setFilters(state, action: PayloadAction<FilterPayload>) {
      state.filters = action.payload;
      syncDependentFilters(state);
    },
    setStatusTab(state, action: PayloadAction<StatusTab>) {
      state.statusTab = action.payload;
    },
    setScopeTab(state, action: PayloadAction<ScopeTab>) {
      state.scopeTab = action.payload;
    },
    /**
     * After POST add-campaign succeeds: append to the shared catalog in-place.
     * Do not refetch getMetadata — the new option is already in the POST result.
     */
    appendCampaignOption(
      state,
      action: PayloadAction<{ market: string; campaign: FilterOption }>,
    ) {
      if (!state.metadata) return;
      const { market, campaign } = action.payload;
      const scoped = state.metadata.optionsByMarket[market];
      if (!scoped) {
        state.metadata.optionsByMarket[market] = {
          retailer: [],
          channel: [],
          category: [],
          campaign: [campaign],
          business_group: [],
          accountableTeam: [],
          kpisByPillarNumber: {},
        };
        return;
      }
      const exists = scoped.campaign.some(
        (item) => item.value.toLowerCase() === campaign.value.toLowerCase(),
      );
      if (exists) return;
      scoped.campaign.push(campaign);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMetadata.pending, (state) => {
        state.metadataLoading = true;
        state.error = null;
      })
      .addCase(fetchMetadata.fulfilled, (state, action) => {
        state.metadataLoading = false;
        state.metadata = action.payload;
        // Re-prune in case filters were set before metadata loaded.
        syncDependentFilters(state);
      })
      .addCase(fetchMetadata.rejected, (state, action) => {
        state.metadataLoading = false;
        state.error = action.error.message ?? "Failed to load metadata";
      })
      .addCase(fetchOnePagers.pending, (state) => {
        state.listLoading = true;
        state.error = null;
      })
      .addCase(fetchOnePagers.fulfilled, (state, action) => {
        state.listLoading = false;
        state.items = action.payload;
      })
      .addCase(fetchOnePagers.rejected, (state, action) => {
        state.listLoading = false;
        state.error = action.error.message ?? "Failed to load one-pagers";
      })
      .addCase(deleteOnePager.fulfilled, (state, action) => {
        state.items = state.items.filter(
          (item) => item.pager_id !== action.payload,
        );
        state.error = null;
      })
      .addCase(deleteOnePager.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to delete one-pager";
      })
      .addCase(archiveOnePager.fulfilled, (state, action) => {
        patchItemStatus(
          state.items,
          action.payload.pager_id,
          action.payload.status,
        );
        state.error = null;
      })
      .addCase(archiveOnePager.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to archive one-pager";
      })
      .addCase(restoreOnePager.fulfilled, (state, action) => {
        patchItemStatus(
          state.items,
          action.payload.pager_id,
          action.payload.status,
        );
        state.error = null;
      })
      .addCase(restoreOnePager.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to restore one-pager";
      });
  },
});

function patchItemStatus(
  items: OnePagerListItem[],
  pagerId: string,
  status: OnePagerStatus,
) {
  const item = items.find((row) => row.pager_id === pagerId);
  if (item) item.status = status;
}

export const {
  toggleFilterValue,
  clearFilters,
  clearFilterValue,
  setFilters,
  setStatusTab,
  setScopeTab,
  appendCampaignOption,
} = landingSlice.actions;

export default landingSlice.reducer;

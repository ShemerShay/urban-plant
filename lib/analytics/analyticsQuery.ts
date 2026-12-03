import type { DateFilterValue } from "@/lib/dateFilter";
import {
  isDateFilterPresetId,
  normalizeDateFilterValue,
  parseCalendarYmd,
  type DateFilterPresetId,
} from "@/lib/dateFilter";
import { DEFAULT_INVENTORY_TYPE, parseInventoryType, type InventoryType } from "@/lib/inventoryType";
import { routes } from "@/lib/routes";

export type AnalyticsInventoryFilter = InventoryType | "all";

export const DEFAULT_ANALYTICS_INVENTORY_FILTER: AnalyticsInventoryFilter =
  DEFAULT_INVENTORY_TYPE;

/**
 * Fresh /admin/analytics. Day bounds come from the shared filter in Asia/Jerusalem.
 * Explicit `date=today` still selects today.
 */
export const DEFAULT_ANALYTICS_DATE_PRESET: DateFilterPresetId = "today";

export type AnalyticsArea = "overall" | "logistics" | "financial";

export const DEFAULT_ANALYTICS_AREA: AnalyticsArea = "overall";

/** Sentinel `partner` query value for catalog / online-shop analytics scope. */
export const ANALYTICS_ONLINE_SHOP_SCOPE = "online_shop";

export type AnalyticsFilterState = {
  inventoryType: AnalyticsInventoryFilter;
  dateFilter: DateFilterValue;
  /**
   * Null is Cleaf (all channels).
   * `online_shop` is catalog-only.
   * Any other value is `partners.id`.
   */
  partnerId: string | null;
  /**
   * `all` keeps every sale. `none` is a stored pot id of null.
   * Any other value is `pots.id`.
   */
  pot: string;
  area: AnalyticsArea;
};

export function isAnalyticsOnlineShopScope(partnerId: string | null | undefined): boolean {
  return partnerId === ANALYTICS_ONLINE_SHOP_SCOPE;
}

/** Real partner brand — not Cleaf and not online shop. */
export function isAnalyticsPartnerScope(partnerId: string | null | undefined): boolean {
  return typeof partnerId === "string" && partnerId !== "" && !isAnalyticsOnlineShopScope(partnerId);
}

const ANALYTICS_POT_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const DEFAULT_ANALYTICS_POT = "all";

/** `all`, `none`, or a pot uuid. Anything else is every pot. */
export function parseAnalyticsPot(raw: string | undefined | null): string {
  const value = (raw ?? "").trim();
  if (!value || value === DEFAULT_ANALYTICS_POT) return DEFAULT_ANALYTICS_POT;
  if (value === "none") return "none";
  if (ANALYTICS_POT_UUID.test(value)) return value;
  return DEFAULT_ANALYTICS_POT;
}

export function parseAnalyticsArea(raw: string | undefined | null): AnalyticsArea {
  const value = (raw ?? "").trim();
  if (value === "logistics" || value === "financial" || value === "overall") return value;
  return DEFAULT_ANALYTICS_AREA;
}

export function parseAnalyticsPartnerId(raw: string | undefined | null): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  if (value === ANALYTICS_ONLINE_SHOP_SCOPE) return ANALYTICS_ONLINE_SHOP_SCOPE;
  return value;
}

export function parseAnalyticsInventoryType(
  raw: string | undefined | null,
): AnalyticsInventoryFilter {
  const v = (raw ?? "").trim();
  if (v === "all") return "all";
  return parseInventoryType(v) ?? DEFAULT_ANALYTICS_INVENTORY_FILTER;
}

export function parseAnalyticsDateFilter(
  input: {
    date?: string | undefined;
    from?: string | undefined;
    to?: string | undefined;
  },
  now: Date = new Date(),
): DateFilterValue {
  const from = parseCalendarYmd(input.from);
  const to = parseCalendarYmd(input.to);
  if (from && to) {
    return normalizeDateFilterValue({ mode: "range", from, to }, now);
  }
  if (isDateFilterPresetId(input.date)) {
    return { mode: "preset", presetId: input.date };
  }
  return { mode: "preset", presetId: DEFAULT_ANALYTICS_DATE_PRESET };
}

export function parseAnalyticsFilterState(
  input: {
    inventoryType?: string | undefined;
    date?: string | undefined;
    from?: string | undefined;
    to?: string | undefined;
    partner?: string | undefined;
    pot?: string | undefined;
    area?: string | undefined;
  },
  now: Date = new Date(),
): AnalyticsFilterState {
  return {
    inventoryType: parseAnalyticsInventoryType(input.inventoryType),
    dateFilter: parseAnalyticsDateFilter(input, now),
    partnerId: parseAnalyticsPartnerId(input.partner),
    pot: parseAnalyticsPot(input.pot),
    area: parseAnalyticsArea(input.area),
  };
}

export function analyticsQueryUrl(state: AnalyticsFilterState): string {
  const params = new URLSearchParams();
  if (state.inventoryType !== DEFAULT_ANALYTICS_INVENTORY_FILTER) {
    params.set("inventoryType", state.inventoryType);
  }
  if (state.dateFilter.mode === "range") {
    params.set("from", state.dateFilter.from);
    params.set("to", state.dateFilter.to);
  } else if (state.dateFilter.presetId !== DEFAULT_ANALYTICS_DATE_PRESET) {
    params.set("date", state.dateFilter.presetId);
  }
  if (state.partnerId) params.set("partner", state.partnerId);
  if (state.pot !== DEFAULT_ANALYTICS_POT) params.set("pot", state.pot);
  if (state.area !== DEFAULT_ANALYTICS_AREA) params.set("area", state.area);
  return routes.admin.analyticsWithQuery(params.toString());
}

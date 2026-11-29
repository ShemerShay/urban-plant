import type { Locale } from "@/lib/locale";
import { t } from "@/lib/messages";

export type CatalogDimensionInput = {
  diameterCm?: number | null;
  heightMinCm?: number | null;
  heightMaxCm?: number | null;
};

/**
 * Dimensions for the active catalog selection only.
 * Height comes from the selected plant size. Diameter comes from the
 * selected pot variant. A no-pot selection or missing pot leaves diameter unset.
 */
export function selectionCatalogDimensions(input: {
  size?: {
    heightMinCm?: number | null;
    heightMaxCm?: number | null;
  } | null;
  variant?: {
    potId?: string | null;
    potDiameterCm?: number | null;
  } | null;
}): CatalogDimensionInput {
  const size = input.size;
  const variant = input.variant;
  return {
    heightMinCm: size?.heightMinCm,
    heightMaxCm: size?.heightMaxCm,
    diameterCm:
      variant?.potId != null ? (variant.potDiameterCm ?? undefined) : undefined,
  };
}

/** Whole centimetres stay whole. Two-decimal values drop trailing zeros. */
export function formatCm(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (!Number.isFinite(rounded)) return "";
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

/** Empty is clear. A value must be greater than 0 and have at most 2 decimals. */
export function parseAdminCentimetres(
  value: string,
): { ok: true; value: number | null } | { ok: false } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(trimmed)) return { ok: false };
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n <= 0) return { ok: false };
  return { ok: true, value: n };
}

function formatHeightCm(min?: number | null, max?: number | null): string | null {
  const lo = min != null && Number.isFinite(min) && min > 0 ? formatCm(min) : null;
  const hi = max != null && Number.isFinite(max) && max > 0 ? formatCm(max) : null;
  if (lo && hi) return lo === hi ? lo : `${lo}\u2013${hi}`;
  return lo ?? hi;
}

/** Keep 40–50 in order inside Hebrew (RTL) text. */
function ltr(value: string): string {
  return `\u2066${value}\u2069`;
}

/**
 * Customer catalog line under the S/M/L selector.
 * Only the parts that exist are included. Nothing available returns null.
 */
export function formatCatalogDimensions(
  locale: Locale,
  input: CatalogDimensionInput,
): string | null {
  const parts: string[] = [];
  const height = formatHeightCm(input.heightMinCm, input.heightMaxCm);
  if (height) {
    parts.push(t(locale, "shop.dimensionHeight", { cm: ltr(height) }));
  }
  if (input.diameterCm != null && Number.isFinite(input.diameterCm) && input.diameterCm > 0) {
    parts.push(
      t(locale, "shop.dimensionDiameter", { cm: ltr(formatCm(input.diameterCm)) }),
    );
  }
  if (parts.length === 0) return null;
  return parts.join(" \u00B7 ");
}

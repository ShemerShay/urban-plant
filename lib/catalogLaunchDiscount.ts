/**
 * Cleaf Store (catalog) launch discount.
 * Single source of truth for the percent and payable Store price.
 * Does not change offers.consumer_price. POS/partner paths must not import this
 * into charge calculation unless they intentionally opt in.
 *
 * When active, the final Store payable price is rounded to the nearest whole
 * shekel (Math.round). That same amount must be used for browse, cart,
 * checkout, Cardcom, payment-prep, and stored order lines.
 */

export const CATALOG_LAUNCH_DISCOUNT_PERCENT = 10;

/** Launch discount is active for catalog/store only. */
export function isCatalogLaunchDiscountActive(): boolean {
  return true;
}

/** Percent to apply in catalog charge paths. 0 when inactive. */
export function catalogLaunchDiscountPercent(): number {
  return isCatalogLaunchDiscountActive() ? CATALOG_LAUNCH_DISCOUNT_PERCENT : 0;
}

/** Round to 2 decimal places using integer cents (same spirit as catalog money helpers). */
export function roundCatalogMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * Apply launch discount to a list/offer price.
 * Cent-safe discount, then nearest whole shekel for the Store payable price.
 * When percent is 0, returns the list price unchanged (no whole-shekel rounding).
 */
export function applyCatalogLaunchDiscount(
  listPrice: number,
  percent: number = catalogLaunchDiscountPercent(),
): number {
  const listCents = Math.round(listPrice * 100);
  if (!(listCents > 0)) return 0;
  if (!(percent > 0)) return listCents / 100;
  const discountedCents = Math.round((listCents * (100 - percent)) / 100);
  return Math.round(discountedCents / 100);
}

export type CatalogPricedUnit = {
  /** Original offer / list price (source of truth from offers.consumer_price). */
  listPrice: number;
  /** Price the customer pays (whole shekel when discount is active). */
  unitPrice: number;
  /** Active percent, or null when no discount. */
  discountPercent: number | null;
};

export function catalogLaunchUnitPrice(listPrice: number): CatalogPricedUnit {
  const list = roundCatalogMoney(listPrice);
  const percent = catalogLaunchDiscountPercent();
  if (!(percent > 0)) {
    return { listPrice: list, unitPrice: list, discountPercent: null };
  }
  const unitPrice = applyCatalogLaunchDiscount(list, percent);
  if (unitPrice >= list) {
    return { listPrice: list, unitPrice: list, discountPercent: null };
  }
  return { listPrice: list, unitPrice, discountPercent: percent };
}

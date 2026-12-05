import { formatCatalogPrice } from "@/lib/catalogPriceFormat";
import type { Locale } from "@/lib/locale";
import { t } from "@/lib/messages";
import type { PlantProduct } from "@/lib/types";

type CatalogLaunchPriceProps = {
  unitPrice: number;
  listPrice?: number | null;
  currency: PlantProduct["currency"];
  locale: Locale;
  className?: string;
  /** Classes for the payable price text. */
  priceClassName?: string;
  /** When true, show the launch discount label under the prices. */
  showLabel?: boolean;
};

/**
 * Catalog price with optional launch strikethrough.
 * unitPrice is the Store payable price (already whole-shekel when discount is active);
 * listPrice is the original offer price.
 */
export function CatalogLaunchPrice({
  unitPrice,
  listPrice,
  currency,
  locale,
  className,
  priceClassName = "text-foreground",
  showLabel = true,
}: CatalogLaunchPriceProps) {
  const showDiscount =
    listPrice != null && Number.isFinite(listPrice) && listPrice > unitPrice;
  const payable = formatCatalogPrice(unitPrice, currency, locale);

  if (!showDiscount) {
    return <span className={className ?? priceClassName}>{payable}</span>;
  }

  const original = formatCatalogPrice(listPrice, currency, locale);

  return (
    <span className={className ? className : "inline-flex flex-col items-start gap-0.5"}>
      <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-neutral-500 line-through decoration-neutral-400">
          {original}
        </span>
        <span className={priceClassName}>{payable}</span>
      </span>
      {showLabel ? (
        <span className="text-caption font-medium text-brand">{t(locale, "shop.launchDiscount")}</span>
      ) : null}
    </span>
  );
}

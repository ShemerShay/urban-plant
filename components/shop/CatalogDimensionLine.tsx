import { formatCatalogDimensions } from "@/lib/catalogDimensions";
import type { Locale } from "@/lib/locale";

export function CatalogDimensionLine({
  locale,
  diameterCm,
  heightMinCm,
  heightMaxCm,
  className = "text-caption mt-1 text-neutral-600",
}: {
  locale: Locale;
  diameterCm?: number | null;
  heightMinCm?: number | null;
  heightMaxCm?: number | null;
  className?: string;
}) {
  const text = formatCatalogDimensions(locale, { diameterCm, heightMinCm, heightMaxCm });
  if (!text) return null;
  return <p className={className}>{text}</p>;
}

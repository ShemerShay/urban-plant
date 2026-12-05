"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { usePostHog } from "posthog-js/react";

import { useShopSizeFilter } from "@/components/shop/ShopCatalogSizeFilter";
import { CatalogDimensionLine } from "@/components/shop/CatalogDimensionLine";
import { CatalogLaunchPrice } from "@/components/shop/CatalogLaunchPrice";
import { CatalogSizeOptions } from "@/components/shop/CatalogSizeOptions";
import { selectionCatalogDimensions } from "@/lib/catalogDimensions";
import {
  ANALYTICS_EVENTS,
  captureAnalyticsEvent,
} from "@/lib/analyticsEvents";
import {
  addCatalogCartItem,
  catalogCartItemKey,
  catalogCartLineAmount,
} from "@/lib/catalogCart";
import { useCatalogCart, writeCatalogCart } from "@/lib/catalogCartStore";
import type { CatalogShopCard, CatalogShopSize, CatalogShopVariant } from "@/lib/catalogShop";
import {
  catalogSizeChoices,
  comparePotBearingVariants,
  defaultCatalogCardSizeId,
  extraPotCount,
  resolveCardConfiguration,
  resolveExplicitConfiguration,
  variantIsEligible,
} from "@/lib/catalogShopSelection";
import { localizedPlantText } from "@/lib/plantDisplay";
import { t } from "@/lib/messages";
import { routes } from "@/lib/routes";
import type { Locale } from "@/lib/locale";

const choiceFocusClass =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55 focus-visible:ring-offset-2";

const potChipClass = (selected: boolean) =>
  `text-caption inline-flex h-7 items-center justify-center rounded-full px-2.5 font-medium whitespace-nowrap transition ${choiceFocusClass} ${
    selected
      ? "bg-brand text-white"
      : "bg-neutral-100 text-foreground hover:bg-neutral-200/80"
  }`;

function eligibleNoPotVariant(size: CatalogShopSize | undefined): CatalogShopVariant | null {
  if (!size) return null;
  return (
    size.variants.find((variant) => variant.potId == null && variantIsEligible(size, variant)) ??
    null
  );
}

function eligiblePotVariants(size: CatalogShopSize | undefined): CatalogShopVariant[] {
  if (!size) return [];
  return size.variants
    .filter((variant) => variant.potId != null && variantIsEligible(size, variant))
    .sort(comparePotBearingVariants);
}

/** Product page reads these when the card link is opened. */
function shopPlantHref(plantId: string, sizeId: string, variantId: string): string {
  const params = new URLSearchParams({ size: sizeId, variant: variantId });
  return `${routes.shop.plant(plantId)}?${params.toString()}`;
}

/** Shop default is the eligible no-pot offer. A pot is the default only when no no-pot offer exists. */
function defaultSellableVariantId(size: CatalogShopSize | undefined): string {
  const noPot = eligibleNoPotVariant(size);
  if (noPot) return noPot.id;
  if (!size) return "";
  return resolveCardConfiguration(size)?.sellableVariantId ?? "";
}

export function ShopPlantCardActions({
  plant,
  locale,
  children,
}: {
  plant: Pick<CatalogShopCard, "id" | "currency" | "sizes">;
  locale: Locale;
  children?: ReactNode;
}) {
  const posthog = usePostHog();
  const cart = useCatalogCart();
  const filter = useShopSizeFilter();
  const sizeOptions = catalogSizeChoices(plant.sizes);
  const defaultSizeId = defaultCatalogCardSizeId(plant.sizes, filter);
  const initialSize = sizeOptions.find((size) => size.id === defaultSizeId);
  const [selectedSizeId, setSelectedSizeId] = useState(defaultSizeId);
  const [selectedVariantId, setSelectedVariantId] = useState(defaultSellableVariantId(initialSize));
  const [trackedFilter, setTrackedFilter] = useState(filter);
  const [justAdded, setJustAdded] = useState(false);

  if (trackedFilter !== filter) {
    setTrackedFilter(filter);
    setSelectedSizeId(defaultSizeId);
    setSelectedVariantId(
      defaultSellableVariantId(sizeOptions.find((size) => size.id === defaultSizeId)),
    );
  }

  const selectedSize = sizeOptions.find((size) => size.id === selectedSizeId);
  const selectedVariant = selectedSize?.variants.find((variant) => variant.id === selectedVariantId);
  /** Height from selected size, diameter from selected pot only. */
  const dimensionLine = selectionCatalogDimensions({
    size: selectedSize,
    variant: selectedVariant,
  });
  const noPotVariant = eligibleNoPotVariant(selectedSize);
  const potOptions = eligiblePotVariants(selectedSize);
  const visiblePot = potOptions[0] ?? null;
  const extraOptions = extraPotCount(potOptions.length);
  const resolved =
    selectedSize && selectedVariantId
      ? resolveExplicitConfiguration(selectedSize, selectedVariantId)
      : null;
  const productHref = resolved
    ? shopPlantHref(plant.id, resolved.plantSizeId, resolved.sellableVariantId)
    : routes.shop.plant(plant.id);
  const cartQty =
    resolved == null
      ? 0
      : (cart.items.find(
          (item) =>
            catalogCartItemKey(item) ===
            catalogCartItemKey({
              plantId: plant.id,
              plantSizeId: resolved.plantSizeId,
              sellableVariantId: resolved.sellableVariantId,
              offerId: resolved.offerId,
            }),
        )?.quantity ?? 0);
  const canAdd = resolved != null && cartQty < resolved.availableQuantity;

  useEffect(() => {
    if (!justAdded) return;
    const timeout = window.setTimeout(() => setJustAdded(false), 1500);
    return () => window.clearTimeout(timeout);
  }, [justAdded]);

  function selectSize(id: string) {
    setSelectedSizeId(id);
    setSelectedVariantId(defaultSellableVariantId(sizeOptions.find((size) => size.id === id)));
  }

  async function addToCart() {
    if (!resolved || !canAdd) return;
    const result = addCatalogCartItem(
      cart,
      {
        plantId: plant.id,
        plantSizeId: resolved.plantSizeId,
        sellableVariantId: resolved.sellableVariantId,
        offerId: resolved.offerId,
      },
      resolved.availableQuantity,
    );
    if (!result.added) return;
    writeCatalogCart(result.cart);
    captureAnalyticsEvent(posthog, ANALYTICS_EVENTS.addToCart, {
      plant_id: plant.id,
      plant_variant_id: resolved.plantSizeId,
      sellable_variant_id: resolved.sellableVariantId,
      offer_id: resolved.offerId,
      ...(resolved.potId ? { pot_id: resolved.potId } : {}),
      quantity: 1,
      amount: catalogCartLineAmount(resolved.unitPrice, 1),
      channel: "catalog",
    });
    setJustAdded(true);
  }

  return (
    <>
      {children ? (
        <Link
          href={productHref}
          className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55 focus-visible:ring-offset-2"
        >
          {children}
        </Link>
      ) : null}
      <div className="mx-auto w-4/5">
      {selectedSize ? (
        <div className="mt-2">
          <CatalogSizeOptions
            sizes={plant.sizes}
            selectedId={selectedSize.id}
            onSelect={selectSize}
            locale={locale}
            compact
          />
          <CatalogDimensionLine
            locale={locale}
            diameterCm={dimensionLine.diameterCm}
            heightMinCm={dimensionLine.heightMinCm}
            heightMaxCm={dimensionLine.heightMaxCm}
          />
        </div>
      ) : null}
      {resolved ? (
        <div className="text-caption mt-1 text-neutral-600">
          <CatalogLaunchPrice
            unitPrice={resolved.unitPrice}
            listPrice={resolved.listPrice}
            currency={plant.currency}
            locale={locale}
            priceClassName="text-neutral-700"
          />
        </div>
      ) : null}
      {noPotVariant || potOptions.length > 0 ? (
        <div
          className="mt-2 inline-flex items-center gap-1.5 flex-wrap"
          role="radiogroup"
          aria-label={t(locale, "shop.pots")}
        >
          {noPotVariant ? (
            <button
              type="button"
              role="radio"
              aria-checked={Boolean(resolved && resolved.potId == null)}
              onClick={() => setSelectedVariantId(noPotVariant.id)}
              className={potChipClass(Boolean(resolved && resolved.potId == null))}
            >
              {t(locale, "shop.noPot")}
            </button>
          ) : null}
          {visiblePot ? (
            <button
              type="button"
              role="radio"
              aria-checked={resolved?.sellableVariantId === visiblePot.id}
              aria-label={
                localizedPlantText(locale, visiblePot.potName, visiblePot.potNameHe) ||
                t(locale, "shop.pots")
              }
              onClick={() => setSelectedVariantId(visiblePot.id)}
              className={`${choiceFocusClass} ${
                resolved?.sellableVariantId === visiblePot.id
                  ? "relative h-6 w-6 overflow-hidden rounded-md bg-neutral-100 ring-2 ring-brand ring-offset-1"
                  : "relative h-6 w-6 overflow-hidden rounded-md border border-black/15 bg-neutral-100"
              }`}
            >
              {visiblePot.potImage ? (
                <Image
                  src={visiblePot.potImage}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="24px"
                />
              ) : null}
            </button>
          ) : null}
          {extraOptions > 0 ? (
            <Link
              href={productHref}
              aria-label={t(locale, "shop.morePotColors")}
              className={`text-caption text-neutral-700 ${choiceFocusClass}`}
            >
              +{extraOptions}
            </Link>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        disabled={!canAdd}
        onClick={() => {
          void addToCart();
        }}
        className={`text-caption mt-2 flex min-h-7 w-full items-center justify-center rounded-full px-2 py-1 text-center font-semibold whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55 focus-visible:ring-offset-2 ${
          canAdd
            ? "border border-brand bg-transparent text-brand transition hover:bg-brand-muted/15"
            : "cursor-not-allowed bg-neutral-200 text-neutral-500"
        }`}
      >
        {justAdded ? t(locale, "shop.addedToCart") : t(locale, "shop.addToCart")}
      </button>
    </div>
    </>
  );
}

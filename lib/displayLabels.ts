import type { Locale } from "@/lib/locale";
import { t, type MessageKey } from "@/lib/messages";
import {
  PLANT_IMAGE_GIF_TOO_LARGE_MESSAGE,
  PLANT_IMAGE_PREPROCESS_FAILED_MESSAGE,
  PLANT_IMAGE_PROCESSED_TOO_LARGE_MESSAGE,
  PLANT_IMAGE_SOURCE_TOO_LARGE_MESSAGE,
  PLANT_IMAGE_UNPROCESSABLE_MESSAGE,
  PLANT_IMAGE_UNSUPPORTED_TYPE_MESSAGE,
  PLANT_IMAGE_UPLOAD_FAILED_MESSAGE,
} from "@/lib/plantImageUpload";
import type { CheckoutFieldErrors, CheckoutFieldKey } from "@/lib/checkoutValidation";
import type { OrderChannel } from "@/lib/orderSaleIdentity";
import type { PurchaseEmailStatus } from "@/lib/orderTypes";
import type { InventoryStatus, OrderStatus, PlantStatus } from "@/lib/status";
import type { PosSpotStatus } from "@/lib/posSpotTypes";
import type { LightLevel } from "@/lib/types";

export function inventoryStatusLabel(locale: Locale, status: InventoryStatus): string {
  switch (status) {
    case "available":
      return t(locale, "status.inventory.available");
    case "sold":
      return t(locale, "status.inventory.sold");
    case "inactive":
      return t(locale, "status.inventory.inactive");
    case "held_for_payment":
      return t(locale, "status.inventory.held_for_payment");
  }
}

export function orderStatusLabel(locale: Locale, status: OrderStatus): string {
  switch (status) {
    case "pending_payment":
      return t(locale, "status.order.pending_payment");
    case "sold":
      return t(locale, "status.order.sold");
    case "picked_up":
      return t(locale, "status.order.picked_up");
    case "delivered":
      return t(locale, "status.order.delivered");
    case "cancelled":
      return t(locale, "status.order.cancelled");
  }
}

export function plantStatusLabel(locale: Locale, status: PlantStatus): string {
  switch (status) {
    case "available":
      return t(locale, "status.plant.available");
    case "sold":
      return t(locale, "status.plant.sold");
    case "picked_up":
      return t(locale, "status.plant.picked_up");
    case "delivered":
      return t(locale, "status.plant.delivered");
    case "cancelled":
      return t(locale, "status.plant.cancelled");
  }
}

export function adminHeldForPaymentLabel(locale: Locale): string {
  return t(locale, "status.admin.held_for_payment");
}

export function lightLabel(locale: Locale, light: LightLevel): string {
  switch (light) {
    case "Low light":
      return t(locale, "plant.light.low");
    case "Medium light":
      return t(locale, "plant.light.medium");
    case "Bright indirect light":
      return t(locale, "plant.light.brightIndirect");
    case "Direct sun":
      return t(locale, "plant.light.directSun");
  }
}

export function fulfillmentLabel(locale: Locale, method: "delivery" | "pickup"): string {
  return method === "pickup"
    ? t(locale, "checkout.fulfillment.pickup")
    : t(locale, "checkout.fulfillment.delivery");
}

export function orderChannelLabel(locale: Locale, channel: OrderChannel): string {
  return channel === "catalog"
    ? t(locale, "admin.orders.channelCatalog")
    : t(locale, "admin.orders.channelPartner");
}

export function purchaseEmailStatusLabel(
  locale: Locale,
  status: PurchaseEmailStatus,
): string {
  switch (status) {
    case "pending":
      return t(locale, "admin.orders.emailStatus.pending");
    case "processing":
      return t(locale, "admin.orders.emailStatus.processing");
    case "sent":
      return t(locale, "admin.orders.emailStatus.sent");
    case "failed":
      return t(locale, "admin.orders.emailStatus.failed");
    case "skipped":
      return t(locale, "admin.orders.emailStatus.skipped");
  }
}

export function productPageCtaDisplay(
  locale: Locale,
  status: PosSpotStatus,
  availableCtaText: string,
): string {
  if (status === "held_for_payment") return t(locale, "plant.cta.held");
  if (status === "sold") return t(locale, "plant.cta.sold");
  return availableCtaText;
}

export function translateCheckoutFieldErrors(
  locale: Locale,
  errors: CheckoutFieldErrors,
): Partial<Record<CheckoutFieldKey, string>> {
  const out: Partial<Record<CheckoutFieldKey, string>> = {};
  for (const key of Object.keys(errors) as CheckoutFieldKey[]) {
    const msgKey = errors[key];
    if (msgKey) out[key] = t(locale, msgKey);
  }
  return out;
}

const API_ERROR_KEYS: Record<string, MessageKey> = {
  "Could not start payment. Try again.": "checkout.error.startPayment",
  "Could not restart payment. Try again.": "checkout.error.restartPayment",
  "Could not retry payment. Try again.": "checkout.error.retryPayment",
  "Payment is temporarily unavailable. Try again later.": "checkout.error.unavailable",
  "Payment session is not available to retry.": "checkout.error.retrySession",
  "This order is no longer held for your payment.": "shop.error.orderNoLongerHeld",
  "Payment is already being prepared. Please wait.": "checkout.error.alreadyPreparing",
  "This POS Spot is not available for purchase.": "checkout.error.spotUnavailable",
  "This POS Spot is no longer available for purchase.": "checkout.error.spotNoLonger",
  "Offer is not available": "checkout.error.offerUnavailable",
  "Pickup is not available at this location.": "checkout.error.pickupUnavailable",
  "Please enter a valid 10-digit Israeli phone number.": "validation.phone",
  "fullName is required": "validation.required",
  "Incorrect password.": "admin.login.badPassword",
  "Network error. Try again.": "common.networkError",
  "Could not load partners": "admin.partners.loadFailed",
  "Could not load POS spots": "admin.pos.loadFailed",
  "Could not save partner": "admin.partners.saveFailed",
  "Could not create partner": "admin.partners.createFailed",
  "Could not save POS Spot": "admin.qr.saveFailed",
  "This variant has no remaining Back Office stock": "admin.pos.inventorySource.zeroStock",
  "inventorySource is required for Place and Replace": "admin.pos.inventorySource.required",
  "Place requires a variant-backed Offer": "admin.partners.detail.legacyOfferHint",
  "inventorySource is invalid": "admin.pos.inventorySource.invalid",
  [PLANT_IMAGE_UNSUPPORTED_TYPE_MESSAGE]: "admin.image.unsupportedType",
  [PLANT_IMAGE_SOURCE_TOO_LARGE_MESSAGE]: "admin.image.sourceTooLarge",
  [PLANT_IMAGE_GIF_TOO_LARGE_MESSAGE]: "admin.image.gifTooLarge",
  [PLANT_IMAGE_PREPROCESS_FAILED_MESSAGE]: "admin.image.preprocessFailed",
  [PLANT_IMAGE_PROCESSED_TOO_LARGE_MESSAGE]: "admin.image.processedTooLarge",
  [PLANT_IMAGE_UPLOAD_FAILED_MESSAGE]: "admin.image.uploadFailed",
  [PLANT_IMAGE_UNPROCESSABLE_MESSAGE]: "admin.image.unprocessable",
  "Could not load library": "admin.image.loadLibraryFailed",
  "Network error while loading library": "admin.image.loadLibraryNetwork",
  "Could not save plant": "admin.plants.saveFailed",
  "Could not delete plant": "admin.plants.deleteFailed",
  "This plant has an active offer and cannot be removed": "admin.plants.deleteBlockedOffer",
  "This plant is assigned to a POS and cannot be removed": "admin.plants.deleteBlockedPos",
  "This plant has an unfinished payment and cannot be removed":
    "admin.plants.deleteBlockedPayment",
  "This plant has an open placement and cannot be removed":
    "admin.plants.deleteBlockedPlacement",
  "This plant has an active catalog hold and cannot be removed":
    "admin.plants.deleteBlockedHold",
  "Could not load plants": "admin.plants.loadFailed",
  "Network error while loading plants": "admin.plants.loadNetworkError",
  "Could not create plant": "admin.plants.createFailed",
  "Cannot delete this size: used by a Sellable Variant":
    "admin.plants.variants.deleteBlockedSellable",
  "Cannot delete this size: has inventory/history":
    "admin.plants.variants.deleteBlockedInventory",
  "Cannot delete this size: used by POS/placement": "admin.plants.variants.deleteBlockedPos",
  "Cannot delete this size: referenced by a historical order":
    "admin.plants.variants.deleteBlockedOrder",
  "This size is in use and cannot be deleted": "admin.plants.variants.deleteBlockedInUse",
  "This plant size already has that pot": "admin.plants.sellableVariants.duplicate",
  "Choose an active pot": "admin.plants.sellableVariants.inactivePot",
  "This variant is used by an active offer. Create a new variant for a different configuration.":
    "admin.plants.sellableVariants.activeOfferLocked",
  "Plant size cannot be changed": "admin.plants.sellableVariants.plantSizeLocked",
  "Pot color is not part of this variant": "admin.plants.sellableVariants.potColorRejected",
  "Quantity must be a whole number of 0 or more": "admin.plants.variants.invalidQuantity",
  "supplierPrice must be 0 or greater": "admin.plants.variants.invalidSupplierPrice",
  "supplierPrice must have at most 2 decimal places": "admin.plants.variants.invalidSupplierPrice",
  "diameterCm must be a positive number": "admin.pots.invalidDiameter",
  "diameterCm must have at most 2 decimal places": "admin.pots.invalidDiameter",
  "height must be a positive number": "admin.plants.variants.invalidHeight",
  "height must have at most 2 decimal places": "admin.plants.variants.invalidHeight",
  "heightMinCm cannot exceed heightMaxCm": "admin.plants.variants.invalidHeightRange",
  "Inventory quantity cannot go below 0": "admin.plants.variants.belowZero",
  "Inventory delta cannot be 0": "admin.plants.variants.deltaZero",
  "Inventory delta must be a non-zero integer": "admin.plants.variants.invalidDelta",
  "delta must be a non-zero integer": "admin.plants.variants.invalidDelta",
  "Could not save offer": "admin.offers.saveFailed",
  "Could not load offers": "admin.offers.loadFailed",
  "Network error while loading offers": "admin.offers.loadNetworkError",
  "Could not create offer": "admin.offers.createFailed",
  "This price is already used by another offer for this variant": "admin.offers.priceConflict",
  "Another active Catalog offer already exists for this variant": "admin.offers.catalogConflict",
  "This offer is assigned to a POS and cannot be deleted": "admin.offers.deleteBlockedPos",
  "This offer has an unfinished payment and cannot be deleted": "admin.offers.deleteBlockedPayment",
  "This offer has an open placement and cannot be deleted": "admin.offers.deleteBlockedPlacement",
  "This offer is still referenced and cannot be deleted": "admin.offers.deleteBlockedReference",
  "This price belongs to a removed offer": "admin.offers.removedPrice",
  "This offer was removed from catalog management": "admin.offers.removed",
  "Could not delete offer": "admin.offers.deleteFailed",
};

export function offerStatusLabel(locale: Locale, status: string): string {
  return status === "active"
    ? t(locale, "admin.offer.active")
    : t(locale, "admin.offer.inactive");
}

export function posSpotAdminAvailabilityLabel(locale: Locale, status: PosSpotStatus): string {
  if (status === "held_for_payment") return t(locale, "status.admin.held_for_payment");
  if (status === "sold") return t(locale, "admin.pos.unavailable");
  if (status === "inactive") return t(locale, "status.inventory.inactive");
  return t(locale, "status.inventory.available");
}

export function yesNoLabel(locale: Locale, value: boolean): string {
  return t(locale, value ? "admin.common.yes" : "admin.common.no");
}

export function displayApiError(
  locale: Locale,
  error: string | undefined,
  fallbackKey: MessageKey,
): string {
  if (!error) return t(locale, fallbackKey);
  const key = API_ERROR_KEYS[error];
  return key ? t(locale, key) : t(locale, fallbackKey);
}

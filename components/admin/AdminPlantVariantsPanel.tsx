"use client";

import { useCallback, useEffect, useState } from "react";

import { AdminConfirmDialog } from "@/components/admin/shared/AdminConfirmDialog";
import { useLocale } from "@/components/locale/LocaleProvider";
import { formatCatalogDimensions, formatCm, parseAdminCentimetres } from "@/lib/catalogDimensions";
import { displayApiError } from "@/lib/displayLabels";
import { formatPrice } from "@/lib/mockPlants";
import { t } from "@/lib/messages";
import { isPlantSizeLabel, PLANT_SIZE_LABELS } from "@/lib/plantSizes";
import { routes } from "@/lib/routes";
import type { PlantProduct } from "@/lib/types";

type VariantRow = {
  id: string;
  plantId: string;
  sizeLabel?: string;
  nurseryPotDiameterCm?: number;
  heightMinCm?: number;
  heightMaxCm?: number;
  supplierPrice: number | null;
  quantity: number;
};

function variantLabel(variant: VariantRow, fallback: string): string {
  const size = variant.sizeLabel?.trim();
  if (size) return size;
  if (variant.nurseryPotDiameterCm != null) return `${variant.nurseryPotDiameterCm} cm`;
  return fallback;
}

const ADMIN_QUANTITY_NOTE = "Admin quantity";

function parseSignedInteger(value: string): number | null {
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isInteger(n) ? n : null;
}

function parseNonNegativeInteger(value: string): number | null {
  const n = parseSignedInteger(value);
  if (n == null || n < 0) return null;
  return n;
}

function PlantSizeSelect({
  value,
  onChange,
  label,
  inputClassName,
  labelClassName,
  allowEmpty,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  inputClassName: string;
  labelClassName: string;
  allowEmpty?: boolean;
}) {
  return (
    <label>
      <span className={labelClassName}>{label}</span>
      <select className={inputClassName} value={value} onChange={(e) => onChange(e.target.value)}>
        {allowEmpty ? <option value="">—</option> : null}
        {PLANT_SIZE_LABELS.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </select>
    </label>
  );
}

type VariantsApiResponse = {
  variants?: VariantRow[];
  variant?: VariantRow;
  quantity?: number;
  error?: string;
  ok?: boolean;
};

export function AdminPlantVariantsPanel({
  plant,
  onSizesChanged,
}: {
  plant: PlantProduct;
  onSizesChanged?: () => void;
}) {
  const locale = useLocale();
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [sizeLabel, setSizeLabel] = useState("");
  const [createQuantity, setCreateQuantity] = useState("0");
  const [createSupplierCost, setCreateSupplierCost] = useState("");
  const [createHeightMin, setCreateHeightMin] = useState("");
  const [createHeightMax, setCreateHeightMax] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSize, setEditSize] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editSupplierCost, setEditSupplierCost] = useState("");
  const [editHeightMin, setEditHeightMin] = useState("");
  const [editHeightMax, setEditHeightMax] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadVariants = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await fetch(routes.api.plantVariants(plant.id), {
          cache: "no-store",
          signal,
        });
        const data = (await res.json().catch(() => ({}))) as VariantsApiResponse;
        if (signal?.aborted) return;
        if (!res.ok) {
          setLoadError(displayApiError(locale, data.error, "admin.plants.variants.loadFailed"));
          setVariants([]);
          return;
        }
        setVariants(data.variants ?? []);
      } catch {
        if (signal?.aborted) return;
        setLoadError(t(locale, "admin.plants.variants.loadNetworkError"));
        setVariants([]);
      } finally {
        if (!signal?.aborted) setIsLoading(false);
      }
    },
    [locale, plant.id],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadVariants(controller.signal);
    return () => controller.abort();
  }, [loadVariants]);

  function startEdit(variant: VariantRow) {
    setEditingId(variant.id);
    setEditSize(variant.sizeLabel ?? "");
    setEditQuantity(String(variant.quantity));
    setEditSupplierCost(variant.supplierPrice == null ? "" : String(variant.supplierPrice));
    setEditHeightMin(variant.heightMinCm == null ? "" : formatCm(variant.heightMinCm));
    setEditHeightMax(variant.heightMaxCm == null ? "" : formatCm(variant.heightMaxCm));
    setEditError(null);
  }

  function readHeightPair(
    minValue: string,
    maxValue: string,
  ):
    | { ok: true; min: number | null; max: number | null }
    | { ok: false; reason: "number" | "range" } {
    const min = parseAdminCentimetres(minValue);
    const max = parseAdminCentimetres(maxValue);
    if (!min.ok || !max.ok) return { ok: false, reason: "number" };
    if (min.value != null && max.value != null && min.value > max.value) {
      return { ok: false, reason: "range" };
    }
    return { ok: true, min: min.value, max: max.value };
  }

  async function handleCreate() {
    const quantity = parseNonNegativeInteger(createQuantity);
    if (!isPlantSizeLabel(sizeLabel)) return;
    const heights = readHeightPair(createHeightMin, createHeightMax);
    if (!heights.ok) {
      setCreateError(
        t(
          locale,
          heights.reason === "range"
            ? "admin.plants.variants.invalidHeightRange"
            : "admin.plants.variants.invalidHeight",
        ),
      );
      return;
    }
    if (quantity == null) {
      setCreateError(t(locale, "admin.plants.variants.invalidQuantity"));
      return;
    }
    setIsCreating(true);
    setCreateError(null);
    try {
      const res = await fetch(routes.api.plantVariants(plant.id), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sizeLabel: sizeLabel.trim(),
          quantity,
          supplierPrice: createSupplierCost.trim() === "" ? null : createSupplierCost.trim(),
          heightMinCm: heights.min,
          heightMaxCm: heights.max,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as VariantsApiResponse;
      if (!res.ok) {
        setCreateError(displayApiError(locale, data.error, "admin.plants.variants.createFailed"));
        return;
      }
      setSizeLabel("");
      setCreateQuantity("0");
      setCreateSupplierCost("");
      setCreateHeightMin("");
      setCreateHeightMax("");
      await loadVariants();
      onSizesChanged?.();
    } catch {
      setCreateError(t(locale, "common.networkError"));
    } finally {
      setIsCreating(false);
    }
  }

  async function handleSaveEdit(variant: VariantRow) {
    const heights = readHeightPair(editHeightMin, editHeightMax);
    if (!heights.ok) {
      setEditError(
        t(
          locale,
          heights.reason === "range"
            ? "admin.plants.variants.invalidHeightRange"
            : "admin.plants.variants.invalidHeight",
        ),
      );
      return;
    }
    const quantity = parseNonNegativeInteger(editQuantity);
    if (quantity == null) {
      setEditError(t(locale, "admin.plants.variants.invalidQuantity"));
      return;
    }
    const sizeChanged = isPlantSizeLabel(editSize) && editSize !== (variant.sizeLabel ?? "");
    const delta = quantity - variant.quantity;
    const nextSupplierPrice = editSupplierCost.trim() === "" ? null : editSupplierCost.trim();
    const previousSupplierPrice =
      variant.supplierPrice == null ? null : String(variant.supplierPrice);
    const priceChanged = nextSupplierPrice !== previousSupplierPrice;
    const heightChanged =
      heights.min !== (variant.heightMinCm ?? null) || heights.max !== (variant.heightMaxCm ?? null);
    if (!sizeChanged && delta === 0 && !priceChanged && !heightChanged) {
      setEditingId(null);
      return;
    }

    setIsSaving(true);
    setEditError(null);
    try {
      if (delta !== 0) {
        const res = await fetch(routes.api.plantVariantInventory(plant.id, variant.id), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ delta, note: ADMIN_QUANTITY_NOTE }),
        });
        const data = (await res.json().catch(() => ({}))) as VariantsApiResponse;
        if (!res.ok) {
          setEditError(displayApiError(locale, data.error, "admin.plants.variants.saveFailed"));
          return;
        }
      }
      if (sizeChanged || priceChanged || heightChanged) {
        const res = await fetch(routes.api.plantVariant(plant.id, variant.id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(sizeChanged ? { sizeLabel: editSize } : {}),
            ...(priceChanged ? { supplierPrice: nextSupplierPrice } : {}),
            ...(heightChanged ? { heightMinCm: heights.min, heightMaxCm: heights.max } : {}),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as VariantsApiResponse;
        if (!res.ok) {
          setEditError(displayApiError(locale, data.error, "admin.plants.variants.saveFailed"));
          return;
        }
      }
      setEditingId(null);
      await loadVariants();
      onSizesChanged?.();
    } catch {
      setEditError(t(locale, "common.networkError"));
    } finally {
      setIsSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteId) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await fetch(routes.api.plantVariant(plant.id, deleteId), { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as VariantsApiResponse;
      if (!res.ok) {
        setDeleteError(displayApiError(locale, data.error, "admin.plants.variants.deleteFailed"));
        return;
      }
      setDeleteId(null);
      await loadVariants();
      onSizesChanged?.();
    } catch {
      setDeleteError(t(locale, "common.networkError"));
    } finally {
      setDeleteBusy(false);
    }
  }

  const inputClassName =
    "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900";
  const labelClassName = "text-xs font-medium text-slate-500";

  return (
    <section className="mt-5 border-t border-slate-100 pt-4">
      <h3 className="text-sm font-semibold text-emerald-950">
        {t(locale, "admin.plants.variants.title")}
      </h3>
      <p className="mt-1 text-xs text-slate-500">{t(locale, "admin.plants.variants.intro")}</p>

      {isLoading ? (
        <p className="mt-3 text-sm text-slate-600">{t(locale, "admin.plants.variants.loading")}</p>
      ) : loadError ? (
        <p className="mt-3 text-sm text-red-700">{loadError}</p>
      ) : variants.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">{t(locale, "admin.plants.variants.empty")}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {variants.map((variant) => {
            const heightLine = formatCatalogDimensions(locale, {
              heightMinCm: variant.heightMinCm,
              heightMaxCm: variant.heightMaxCm,
            });
            return (
            <li key={variant.id} className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
              {editingId === variant.id ? (
                <div className="grid gap-2 sm:grid-cols-3">
                  {isPlantSizeLabel(variant.sizeLabel) ? (
                    <PlantSizeSelect
                      value={editSize}
                      onChange={setEditSize}
                      label={t(locale, "admin.plants.variants.sizeLabel")}
                      inputClassName={inputClassName}
                      labelClassName={labelClassName}
                    />
                  ) : (
                    <div>
                      <span className={labelClassName}>
                        {t(locale, "admin.plants.variants.sizeLabel")}
                      </span>
                      <p className="mt-1 text-sm text-slate-800">{variant.sizeLabel?.trim() || "—"}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {t(locale, "admin.plants.variants.legacyKept")}
                      </p>
                    </div>
                  )}
                  <label>
                    <span className={labelClassName}>{t(locale, "admin.plants.variants.quantity")}</span>
                    <input
                      className={inputClassName}
                      type="number"
                      min={0}
                      step={1}
                      value={editQuantity}
                      onChange={(e) => setEditQuantity(e.target.value)}
                    />
                  </label>
                  <label>
                    <span className={labelClassName}>{t(locale, "admin.plants.supplierCost")}</span>
                    <input
                      className={inputClassName}
                      inputMode="decimal"
                      value={editSupplierCost}
                      onChange={(e) => setEditSupplierCost(e.target.value)}
                    />
                  </label>
                  <label>
                    <span className={labelClassName}>{t(locale, "admin.plants.variants.heightMin")}</span>
                    <input
                      className={inputClassName}
                      inputMode="decimal"
                      value={editHeightMin}
                      onChange={(e) => setEditHeightMin(e.target.value)}
                    />
                  </label>
                  <label>
                    <span className={labelClassName}>{t(locale, "admin.plants.variants.heightMax")}</span>
                    <input
                      className={inputClassName}
                      inputMode="decimal"
                      value={editHeightMax}
                      onChange={(e) => setEditHeightMax(e.target.value)}
                    />
                  </label>
                </div>
              ) : (
                <div className="text-sm text-slate-800">
                  <p className="font-medium text-emerald-950">
                    {variantLabel(variant, t(locale, "admin.plants.variants.sizeLabel"))}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {t(locale, "admin.plants.variants.quantity")}: {variant.quantity}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {variant.supplierPrice == null
                      ? t(locale, "admin.plants.variants.supplierCostEmpty")
                      : `${t(locale, "admin.plants.supplierCost")}: ${formatPrice(variant.supplierPrice, plant.currency, locale)}`}
                  </p>
                  {heightLine ? <p className="mt-1 text-xs text-slate-600">{heightLine}</p> : null}
                </div>
              )}

              {editingId === variant.id && editError ? (
                <p className="mt-2 text-sm text-red-700">{editError}</p>
              ) : null}

              <div className="mt-3 flex flex-wrap gap-2">
                {editingId === variant.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleSaveEdit(variant)}
                      disabled={isSaving}
                      className="rounded-xl bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {isSaving ? t(locale, "admin.shared.saving") : t(locale, "admin.shared.save")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      disabled={isSaving}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800"
                    >
                      {t(locale, "admin.shared.cancel")}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => startEdit(variant)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800"
                    >
                      {t(locale, "admin.plants.variants.edit")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteId(variant.id);
                      }}
                      className="rounded-xl border border-red-100 bg-white px-3 py-1.5 text-sm font-semibold text-red-700"
                    >
                      {t(locale, "admin.plants.variants.delete")}
                    </button>
                  </>
                )}
              </div>
            </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 rounded-2xl border border-dashed border-slate-200 p-3">
        <h4 className="text-sm font-medium text-emerald-950">
          {t(locale, "admin.plants.variants.new")}
        </h4>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <PlantSizeSelect
            value={sizeLabel}
            onChange={setSizeLabel}
            label={t(locale, "admin.plants.variants.sizeLabel")}
            inputClassName={inputClassName}
            labelClassName={labelClassName}
            allowEmpty
          />
          <label>
            <span className={labelClassName}>{t(locale, "admin.plants.variants.quantity")}</span>
            <input
              className={inputClassName}
              type="number"
              min={0}
              step={1}
              value={createQuantity}
              onChange={(e) => setCreateQuantity(e.target.value)}
            />
          </label>
          <label>
            <span className={labelClassName}>{t(locale, "admin.plants.supplierCost")}</span>
            <input
              className={inputClassName}
              inputMode="decimal"
              value={createSupplierCost}
              onChange={(e) => setCreateSupplierCost(e.target.value)}
            />
          </label>
          <label>
            <span className={labelClassName}>{t(locale, "admin.plants.variants.heightMin")}</span>
            <input
              className={inputClassName}
              inputMode="decimal"
              value={createHeightMin}
              onChange={(e) => setCreateHeightMin(e.target.value)}
            />
          </label>
          <label>
            <span className={labelClassName}>{t(locale, "admin.plants.variants.heightMax")}</span>
            <input
              className={inputClassName}
              inputMode="decimal"
              value={createHeightMax}
              onChange={(e) => setCreateHeightMax(e.target.value)}
            />
          </label>
        </div>
        {createError ? <p className="mt-2 text-sm text-red-700">{createError}</p> : null}
        <button
          type="button"
          onClick={() => void handleCreate()}
          disabled={isCreating || !isPlantSizeLabel(sizeLabel)}
          className="mt-3 rounded-xl bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {isCreating
            ? t(locale, "admin.common.creating")
            : t(locale, "admin.plants.variants.create")}
        </button>
      </div>

      <AdminConfirmDialog
        open={Boolean(deleteId)}
        title={t(locale, "admin.plants.variants.deleteTitle")}
        message={t(locale, "admin.plants.variants.deleteMessage")}
        confirmLabel={t(locale, "admin.plants.variants.deleteConfirm")}
        destructive
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => {
          if (!deleteBusy) setDeleteId(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </section>
  );
}

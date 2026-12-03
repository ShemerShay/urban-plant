"use client";

import Link from "next/link";

import { t } from "@/lib/messages";
import { routes } from "@/lib/routes";
import type { Locale } from "@/lib/locale";

const linkClass =
  "text-caption font-medium text-brand-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55";

/** Back link for nested shop pages. Cart lives in the sticky PlantPageHeader. */
export function ShopCatalogBar({
  locale,
  showBack = false,
}: {
  locale: Locale;
  showBack?: boolean;
}) {
  if (!showBack) return null;

  return (
    <div className="mb-6 flex items-center justify-start">
      <Link href={routes.shop.index()} className={`${linkClass} inline-flex items-center gap-1`}>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden
          className="h-3.5 w-3.5 rtl:rotate-180"
        >
          <path
            d="M14.5 5.5 8 12l6.5 6.5"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {t(locale, "shop.back")}
      </Link>
    </div>
  );
}

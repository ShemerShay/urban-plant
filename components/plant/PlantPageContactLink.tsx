"use client";

import Link from "next/link";

import { useLocale } from "@/components/locale/LocaleProvider";
import { PUBLIC_INSTAGRAM_URL } from "@/lib/publicContact";
import { t } from "@/lib/messages";
import { DEFAULT_SHOP_ORIGIN, SHOP_HOST } from "@/lib/siteHosts";
import { buildWhatsAppChatUrl } from "@/lib/whatsappContact";
import { routes } from "@/lib/routes";

function IconWhatsApp({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.883 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.890-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

function IconInstagram({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
    </svg>
  );
}

/** Conventional universal-access figure (inline SVG; project has no icon package). */
function IconAccessibility({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="7" r="1.25" fill="currentColor" stroke="none" />
      <path d="M7.5 11.5h9" />
      <path d="M12 10.75v3.25l-2.75 4" />
      <path d="M12 14l2.75 4" />
    </svg>
  );
}

interface PlantPageContactLinkProps {
  /** Required when WhatsApp is shown (default). */
  whatsAppMessage?: string;
  /** Optional public shop link shown below the icon row (POS / success surfaces). */
  showShopSiteLink?: boolean;
  /** WhatsApp icon+link. Off on payment success (recovery CTA already covers chat). */
  showWhatsApp?: boolean;
}

const contactRowClassName =
  "text-body text-brand hover:text-brand-soft inline-flex max-w-full min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-3 py-2 text-center font-semibold underline-offset-4 transition hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55 focus-visible:ring-offset-2";

const socialIconLinkClassName =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55 focus-visible:ring-offset-2";

const accessibilityLinkClassName =
  "text-brand-muted hover:text-brand inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55 focus-visible:ring-offset-2";

const shopSiteLinkClassName =
  "text-caption text-brand-soft hover:text-brand inline-flex min-h-11 items-center justify-center rounded-xl px-3 py-2 font-medium underline-offset-4 transition hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55 focus-visible:ring-offset-2";

/** Public shop marketing link (catalog label beside cleaf.co.il). */
export function ShopSiteLink({ className = "" }: { className?: string }) {
  const locale = useLocale();
  return (
    <a
      href={`${DEFAULT_SHOP_ORIGIN}/`}
      target="_blank"
      rel="noopener noreferrer"
      className={`${shopSiteLinkClassName} ${className}`.trim()}
    >
      <span>{t(locale, "shop.siteLink.catalog")}</span>
      <span aria-hidden className="mx-1.5 text-brand-muted">
        ·
      </span>
      <span>{SHOP_HOST}</span>
      <span className="sr-only">{t(locale, "common.opensNewTab")}</span>
    </a>
  );
}

/** In-page utility row: Instagram (+ optional WhatsApp) and subtle accessibility entry. */
export function PlantPageContactLink({
  whatsAppMessage = "",
  showShopSiteLink = false,
  showWhatsApp = true,
}: PlantPageContactLinkProps) {
  const locale = useLocale();
  const href = showWhatsApp ? buildWhatsAppChatUrl(whatsAppMessage) : null;

  return (
    <div className="mt-14 flex w-full shrink-0 flex-col items-center px-1">
      <div className="flex w-full items-center justify-center">
        <a
          href={PUBLIC_INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t(locale, "plant.contact.instagram")}
          className={socialIconLinkClassName}
        >
          <IconInstagram className="size-5 shrink-0 text-[#E4405F]" />
        </a>
        {showWhatsApp && href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className={contactRowClassName}>
            <IconWhatsApp className="size-5 shrink-0 text-[#25D366]" />
            <span className="min-w-0 break-words">
              {t(locale, "plant.contact.ask")}
              <span className="sr-only">{t(locale, "plant.contact.whatsappSr")}</span>
            </span>
          </a>
        ) : null}

        <Link
          href={routes.customer.accessibility()}
          aria-label={t(locale, "plant.contact.a11yLabel")}
          title={t(locale, "plant.contact.a11yTitle")}
          className={accessibilityLinkClassName}
        >
          <IconAccessibility className="size-4" />
        </Link>
      </div>
      {showShopSiteLink ? <ShopSiteLink className="mt-4" /> : null}
    </div>
  );
}

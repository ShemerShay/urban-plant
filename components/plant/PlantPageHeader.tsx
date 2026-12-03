"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { LanguageSwitcher } from "@/components/locale/LanguageSwitcher";
import { useLocale } from "@/components/locale/LocaleProvider";
import { ShopCart } from "@/components/shop/ShopCart";
import { catalogCartTotalQuantity } from "@/lib/catalogCart";
import { useCatalogCart } from "@/lib/catalogCartStore";
import { t } from "@/lib/messages";
import { routes } from "@/lib/routes";

interface PlantPageHeaderProps {
  knownPartner: string;
  showShopNav?: boolean;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function ShopHeaderCart() {
  const locale = useLocale();
  const cart = useCatalogCart();
  const [open, setOpen] = useState(false);
  const drawerId = useId();
  const total = catalogCartTotalQuantity(cart);

  return (
    <>
      <button
        type="button"
        aria-label={t(locale, "shop.cart")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={drawerId}
        onClick={() => setOpen(true)}
        className="relative flex size-11 items-center justify-center rounded-2xl text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55"
      >
        <svg
          className="size-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M6 7h15l-1.5 9h-12L5 4H2" />
          <circle cx="9" cy="20" r="1.2" />
          <circle cx="18" cy="20" r="1.2" />
        </svg>
        {total > 0 ? (
          <span className="absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold text-white">
            {total}
          </span>
        ) : null}
      </button>
      <ShopCart open={open} onClose={() => setOpen(false)} drawerId={drawerId} />
    </>
  );
}

function ShopHeaderMenu() {
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const drawerId = useId();
  const drawerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const menuButton = menuButtonRef.current;
    document.body.style.overflow = "hidden";
    const firstFocusable = drawerRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    firstFocusable?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        drawerRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [],
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      menuButton?.focus();
    };
  }, [open]);

  return (
    <div>
      <button
        ref={menuButtonRef}
        type="button"
        aria-label={t(locale, "shop.nav.open")}
        aria-expanded={open}
        aria-controls={drawerId}
        onClick={() => setOpen(true)}
        className="flex size-11 items-center justify-center rounded-2xl text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55"
      >
        <svg className="size-6" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M4 7h16M4 12h16M4 17h16"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {open ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label={t(locale, "shop.nav.close")}
            className="absolute inset-0 bg-slate-950/40"
            onClick={() => setOpen(false)}
          />
          <aside
            ref={drawerRef}
            id={drawerId}
            role="dialog"
            aria-modal="true"
            aria-label={t(locale, "shop.nav.open")}
            className="shop-nav-drawer absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col bg-background p-5 shadow-[0_10px_40px_rgba(15,23,42,0.18)]"
          >
            <div className="flex items-center justify-end">
              <button
                type="button"
                aria-label={t(locale, "shop.nav.close")}
                onClick={() => setOpen(false)}
                className="flex size-11 items-center justify-center rounded-2xl text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55"
              >
                <svg className="size-6" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path
                    d="M6 6l12 12M18 6 6 18"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            <nav aria-label={t(locale, "shop.nav.open")} className="mt-6 min-h-0 flex-1 overflow-y-auto">
              <ul className="flex flex-col gap-2">
                <li>
                  <Link
                    href={routes.shop.index()}
                    className="text-body block rounded-2xl px-4 py-3 font-medium text-foreground hover:bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55"
                  >
                    {t(locale, "shop.nav.shop")}
                  </Link>
                </li>
                <li>
                  <Link
                    href={routes.shop.about()}
                    className="text-body block rounded-2xl px-4 py-3 font-medium text-foreground hover:bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55"
                  >
                    {t(locale, "shop.nav.about")}
                  </Link>
                </li>
              </ul>
            </nav>
            <div className="shrink-0 px-4 pt-6">
              <LanguageSwitcher />
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

/** Brand mark + partner label. Logo links to the main shop page. */
export function PlantPageHeader({ knownPartner, showShopNav = false }: PlantPageHeaderProps) {
  const locale = useLocale();
  return (
    <header
      className="sticky top-0 z-40 mb-8 flex flex-row-reverse items-center justify-between gap-3 bg-background py-3"
      dir="ltr"
    >
      <Link
        href={routes.shop.index()}
        aria-label={t(locale, "shop.nav.shop")}
        className="shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/55"
      >
        <img
          src="/brand/cleaf-logo.png"
          alt="Cleaf"
          width={720}
          height={242}
          className="block h-7 w-auto"
        />
      </Link>
      <div className="flex max-w-[70%] items-center gap-1">
        {showShopNav ? <ShopHeaderMenu /> : null}
        {showShopNav ? <ShopHeaderCart /> : null}
        {showShopNav && !knownPartner ? null : (
          <div className="flex flex-col items-start gap-1.5">
            {showShopNav ? null : <LanguageSwitcher />}
            {knownPartner ? (
              <div className="text-caption text-brand-soft flex items-start font-medium tracking-[0.04em]">
                <svg
                  className="text-brand-soft mt-0.5 size-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M12 21s7-4.35 7-10a7 7 0 1 0-14 0c0 5.65 7 10 7 10Z" />
                  <circle cx="12" cy="11" r="2.5" />
                </svg>
                <span>
                  <span className="sr-only">{t(locale, "common.location")}</span>
                  {knownPartner}
                </span>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </header>
  );
}

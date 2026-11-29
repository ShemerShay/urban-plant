"use client";

import { useRef, useState } from "react";
import QRCode from "react-qr-code";

import { BRAND_NAME } from "@/lib/brand";
import type { Locale } from "@/lib/locale";
import { t } from "@/lib/messages";

/** Vector download size. The preview stays small; the file scales for print. */
const PRINT_QR_PX = 1024;

export function AdminCatalogShopQr({ locale, shopUrl }: { locale: Locale; shopUrl: string }) {
  const qrHostRef = useRef<HTMLDivElement>(null);
  const [copyHint, setCopyHint] = useState<string | null>(null);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shopUrl);
      setCopyHint(t(locale, "admin.catalogShopQr.copied"));
    } catch {
      setCopyHint(t(locale, "admin.catalogShopQr.copyFailed"));
    }
    window.setTimeout(() => setCopyHint(null), 2000);
  }

  function handleDownload() {
    const svg = qrHostRef.current?.querySelector("svg");
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    if (!clone.getAttribute("xmlns")) {
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    }
    clone.setAttribute("width", String(PRINT_QR_PX));
    clone.setAttribute("height", String(PRINT_QR_PX));
    const serializer = new XMLSerializer();
    const source = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = `${BRAND_NAME.toLowerCase()}-shop-qr.svg`;
    anchor.click();
    URL.revokeObjectURL(blobUrl);
  }

  return (
    <section className="mb-6 rounded-3xl bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
      <h2 className="text-base font-semibold text-emerald-950">
        {t(locale, "admin.catalogShopQr.title")}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">
        {t(locale, "admin.catalogShopQr.body")}
      </p>
      <p className="mt-2 break-all font-mono text-xs text-slate-700">{shopUrl}</p>
      <div className="mt-4 flex flex-col items-start gap-3">
        <div ref={qrHostRef} className="rounded-xl bg-white p-2">
          <QRCode
            value={shopUrl}
            size={160}
            fgColor="#000000"
            bgColor="#ffffff"
            aria-label={t(locale, "admin.catalogShopQr.aria")}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownload}
            className="rounded-full bg-emerald-800 px-4 py-2 text-sm font-medium text-white"
          >
            {t(locale, "admin.catalogShopQr.download")}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="text-sm font-medium text-emerald-700 underline underline-offset-2"
          >
            {t(locale, "admin.catalogShopQr.copy")}
          </button>
          {copyHint ? <span className="text-xs text-slate-500">{copyHint}</span> : null}
        </div>
      </div>
    </section>
  );
}

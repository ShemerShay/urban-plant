import { PlantPageContactLink } from "@/components/plant/PlantPageContactLink";
import { PlantPageHeader } from "@/components/plant/PlantPageHeader";
import { ShopCatalogGrid } from "@/components/shop/ShopCatalogGrid";
import { ShopPaymentReturnNotice } from "@/components/shop/ShopPaymentReturnNotice";
import { readCatalogShopCards, sortCatalogShopCardsByAvailability } from "@/lib/catalogShop";
import { getLocale } from "@/lib/getLocale";
import { t } from "@/lib/messages";

interface ShopPageProps {
  searchParams: Promise<{
    paymentFailed?: string | string[];
    orderId?: string | string[];
    resume?: string | string[];
  }>;
}

function readParam(raw: string | string[] | undefined): string | null {
  const value = typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] : undefined;
  return value?.trim() || null;
}

export default async function ShopPage({ searchParams }: ShopPageProps) {
  const [locale, plants, sp] = await Promise.all([
    getLocale(),
    readCatalogShopCards(),
    searchParams,
  ]);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="bg-background text-foreground mx-auto min-h-screen w-full max-w-5xl px-6 pb-16"
    >
      <p
        dir="rtl"
        className="mb-4 w-full pt-[4px] text-center text-[13px] font-medium text-foreground"
      >
        <span className="text-[#487B45]">משלוח חינם מעל ₪99</span>
        <span>{" • תל אביב והסביבה"}</span>
      </p>
      <PlantPageHeader knownPartner="" showShopNav />
      <ShopPaymentReturnNotice
        locale={locale}
        paymentFailed={readParam(sp.paymentFailed)}
        orderId={readParam(sp.orderId)}
        resume={readParam(sp.resume)}
      />
      <h1 className="sr-only">{t(locale, "shop.title")}</h1>
      <ShopCatalogGrid plants={sortCatalogShopCardsByAvailability(plants)} locale={locale} />
      <PlantPageContactLink whatsAppMessage={t(locale, "shop.whatsapp")} />
    </main>
  );
}

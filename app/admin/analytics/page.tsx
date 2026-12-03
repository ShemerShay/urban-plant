import { AdminAnalyticsDashboard } from "@/components/admin/AdminAnalyticsDashboard";
import {
  ANALYTICS_ONLINE_SHOP_SCOPE,
  parseAnalyticsFilterState,
} from "@/lib/analytics/analyticsQuery";
import { loadBusinessAnalytics } from "@/lib/analytics/businessAnalytics";
import { getLocale } from "@/lib/getLocale";
import { readPartners } from "@/lib/partnerStorage";
import { readPots } from "@/lib/potStorage";

interface AdminAnalyticsPageProps {
  searchParams: Promise<{
    inventoryType?: string | string[];
    date?: string | string[];
    from?: string | string[];
    to?: string | string[];
    partner?: string | string[];
    pot?: string | string[];
    area?: string | string[];
  }>;
}

function firstParam(v: string | string[] | undefined): string | undefined {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v[0];
  return undefined;
}

export default async function AdminAnalyticsPage({ searchParams }: AdminAnalyticsPageProps) {
  const [sp, locale, partners, pots] = await Promise.all([
    searchParams,
    getLocale(),
    readPartners(),
    readPots(),
  ]);
  const requestedPartner = firstParam(sp.partner)?.trim() ?? "";
  const selectedPartner = partners.find((partner) => partner.id === requestedPartner) ?? null;
  const partnerScope =
    requestedPartner === ANALYTICS_ONLINE_SHOP_SCOPE
      ? ANALYTICS_ONLINE_SHOP_SCOPE
      : selectedPartner?.id;
  const requested = parseAnalyticsFilterState({
    inventoryType: firstParam(sp.inventoryType),
    date: firstParam(sp.date),
    from: firstParam(sp.from),
    to: firstParam(sp.to),
    partner: partnerScope,
    pot: firstParam(sp.pot),
    area: firstParam(sp.area),
  });
  const filters = {
    ...requested,
    pot:
      requested.pot === "all" ||
      requested.pot === "none" ||
      pots.some((pot) => pot.id === requested.pot)
        ? requested.pot
        : "all",
  };
  const data = await loadBusinessAnalytics(filters);
  return (
    <AdminAnalyticsDashboard
      data={data}
      locale={locale}
      partners={partners.map((partner) => ({ id: partner.id, name: partner.name }))}
      pots={pots.map((pot) => ({
        id: pot.id,
        name: pot.name,
        ...(pot.nameHe ? { nameHe: pot.nameHe } : {}),
        ...(pot.diameterCm != null ? { diameterCm: pot.diameterCm } : {}),
      }))}
    />
  );
}

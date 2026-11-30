import type { Metadata } from "next";

import { PlantPageHeader } from "@/components/plant/PlantPageHeader";
import { getLocale } from "@/lib/getLocale";
import { type Locale } from "@/lib/locale";
import { type MessageKey, t } from "@/lib/messages";

const ABOUT_SECTIONS: readonly {
  id: string;
  title: MessageKey;
  paragraphs: readonly MessageKey[];
}[] = [
  {
    id: "about-began",
    title: "about.began.title",
    paragraphs: ["about.began.p1", "about.began.p2", "about.began.p3"],
  },
  {
    id: "about-what",
    title: "about.what.title",
    paragraphs: [
      "about.what.p1",
      "about.what.p2",
      "about.what.p3",
      "about.what.p4",
      "about.what.p5",
      "about.what.p6",
    ],
  },
  {
    id: "about-why",
    title: "about.why.title",
    paragraphs: ["about.why.p1", "about.why.p2", "about.why.p3", "about.why.p4"],
  },
  {
    id: "about-where",
    title: "about.where.title",
    paragraphs: [
      "about.where.p1",
      "about.where.p2",
      "about.where.p3",
      "about.where.p4",
      "about.where.p5",
    ],
  },
];

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: t(locale, "about.title") };
}

function AboutSection({
  locale,
  id,
  title,
  paragraphs,
}: {
  locale: Locale;
  id: string;
  title: MessageKey;
  paragraphs: readonly MessageKey[];
}) {
  return (
    <section aria-labelledby={id} className="space-y-5">
      <h2 id={id} className="text-heading font-semibold text-foreground">
        {t(locale, title)}
      </h2>
      <div className="text-body space-y-5 leading-7 text-slate-700">
        {paragraphs.map((key) => (
          <p key={key}>{t(locale, key)}</p>
        ))}
      </div>
    </section>
  );
}

export default async function AboutPage() {
  const locale = await getLocale();

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="bg-background text-foreground mx-auto min-h-screen w-full max-w-5xl px-6 pt-10 pb-24 sm:px-8"
    >
      <PlantPageHeader knownPartner="" showShopNav />
      <div className="max-w-2xl">
        <h1 id="about-heading" className="text-display font-semibold text-foreground">
          {t(locale, "about.title")}
        </h1>
        <p className="text-heading-sm mt-4 font-medium text-brand-soft">
          {t(locale, "about.subtitle")}
        </p>
        <div className="mt-16 flex flex-col gap-16 sm:mt-20 sm:gap-20">
          {ABOUT_SECTIONS.map((section) => (
            <AboutSection
              key={section.id}
              locale={locale}
              id={section.id}
              title={section.title}
              paragraphs={section.paragraphs}
            />
          ))}
        </div>
      </div>
      <footer className="mt-24 flex flex-col items-center gap-6 text-center sm:mt-32">
        <img
          src="/brand/cleaf-logo.png"
          alt="Cleaf"
          width={720}
          height={242}
          className="block h-8 w-auto"
        />
        <p className="text-body text-brand-soft">{t(locale, "about.signature")}</p>
      </footer>
    </main>
  );
}

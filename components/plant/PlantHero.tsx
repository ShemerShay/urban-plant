interface PlantHeroProps {
  name: string;
  /** Kept optional for call-site compatibility; not shown on customer plant pages. */
  subtitle?: string;
  /** Catalog detail aligns with the size list. POS stays centered. */
  align?: "center" | "start";
}

export function PlantHero({ name, align = "center" }: PlantHeroProps) {
  return (
    <section
      id="plant-hero"
      className={`w-full space-y-3 ${align === "start" ? "text-start" : "text-center"}`}
    >
      <h1
        className="text-display font-medium leading-[1.12] tracking-tight text-foreground sm:text-hero"
      >
        {name}
      </h1>
    </section>
  );
}

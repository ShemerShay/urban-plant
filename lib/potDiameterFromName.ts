/**
 * Standalone pot-diameter token: 1–3 digits, not glued to a letter.
 * Matches the backfill in db/migrations/063_catalog_dimensions.sql.
 * "Torino terracotta 19" → 19. "14-19" and "47a57c36" stay unresolved.
 */

export function standaloneCentimetreTokens(name: string | null | undefined): number[] {
  if (!name) return [];
  const found = new Set<number>();
  const tokens = /(?:^|[^0-9A-Za-z])([0-9]{1,3})(?=[^0-9A-Za-z]|$)/g;
  for (const match of name.matchAll(tokens)) {
    const n = Number(match[1]);
    if (Number.isInteger(n) && n > 0) found.add(n);
  }
  return [...found].sort((a, b) => a - b);
}

export type PotNameDiameter =
  | { status: "diameter"; cm: number }
  | { status: "missing" }
  | { status: "ambiguous" };

/** One shared integer across the English name and the Hebrew name, if present. */
export function classifyPotNameDiameter(
  name: string,
  nameHe?: string | null,
): PotNameDiameter {
  const fromName = standaloneCentimetreTokens(name);
  const fromHe = standaloneCentimetreTokens(nameHe);
  if (
    fromName.length === 1 &&
    (fromHe.length === 0 || (fromHe.length === 1 && fromHe[0] === fromName[0]))
  ) {
    return { status: "diameter", cm: fromName[0]! };
  }
  if (fromHe.length === 1 && fromName.length === 0) {
    return { status: "diameter", cm: fromHe[0]! };
  }
  if (
    fromName.length > 1 ||
    fromHe.length > 1 ||
    (fromName.length === 1 && fromHe.length === 1 && fromName[0] !== fromHe[0])
  ) {
    return { status: "ambiguous" };
  }
  return { status: "missing" };
}

import type { TxKind } from "../categories";
import { daysBetween } from "../schedule";

interface Entry {
  kind: TxKind;
  amountCents: number;
  date: string;
}

/**
 * Casa o que veio do banco com o que já estava anotado à mão: mesmo tipo,
 * mesmo valor e até `maxDays` dias de diferença, sempre o mais próximo.
 * Devolve externalId -> id do lançamento anotado.
 */
export function matchExisting(
  incoming: (Entry & { externalId: string })[],
  existing: (Entry & { id: number })[],
  maxDays = 2,
): Map<string, number> {
  const pairs = incoming.flatMap((a) =>
    existing
      .filter((b) => a.kind === b.kind && a.amountCents === b.amountCents)
      .map((b) => ({ externalId: a.externalId, id: b.id, days: Math.abs(daysBetween(a.date, b.date)) }))
      .filter((p) => p.days <= maxDays),
  );
  pairs.sort((x, y) => x.days - y.days);
  const matches = new Map<string, number>();
  const used = new Set<number>();
  for (const p of pairs) {
    if (matches.has(p.externalId) || used.has(p.id)) continue;
    matches.set(p.externalId, p.id);
    used.add(p.id);
  }
  return matches;
}

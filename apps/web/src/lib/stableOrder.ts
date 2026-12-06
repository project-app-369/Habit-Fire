/**
 * Keeps a list in the order it was first shown while the page stays open, so ticking an item off
 * never makes the rows jump. The server's order only matters for items not seen yet: they keep the
 * slot the server gives them, and the items already on screen fill the other slots in their old order.
 */
export function keepOrder<T extends { kind: string; id: string }>(seen: Map<string, number>, items: readonly T[]): T[] {
  const key = (t: T) => `${t.kind}:${t.id}`;
  const known = items.filter((t) => seen.has(key(t))).sort((a, b) => seen.get(key(a))! - seen.get(key(b))!);
  let k = 0;
  const out = items.map((t) => (seen.has(key(t)) ? known[k++]! : t));
  seen.clear();
  out.forEach((t, i) => seen.set(key(t), i));
  return out;
}

/** Retain unchanged row identities so background reconciliation does not repaint siblings. */
export function reconcileRows<T extends { id: string }>(
  previous: T[] | null,
  incoming: T[],
): T[] {
  const byId = new Map(previous?.map((row) => [row.id, row]));
  const next = incoming.map((row) => {
    const old = byId.get(row.id);
    return old && JSON.stringify(old) === JSON.stringify(row) ? old : row;
  });
  return previous &&
    next.length === previous.length &&
    next.every((row, index) => row === previous[index])
    ? previous
    : next;
}

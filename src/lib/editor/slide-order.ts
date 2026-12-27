/** Non-mutating slide reorder for tap controls. Drag/drop uses insertion indices separately. */
export function moveItemByStep<T>(items: readonly T[], index: number, direction: -1 | 1): T[] {
  const destination = index + direction;
  if (!Number.isInteger(index) || index < 0 || destination < 0 || destination >= items.length) {
    return [...items];
  }
  const next = [...items];
  const original = next[index]!;
  next[index] = next[destination]!;
  next[destination] = original;
  return next;
}

/** Undo one deletion without rolling back edits or ordering of the surviving slides. */
export function restoreDeletedItem<T extends { id: string }>(current: T[], before: readonly T[], deletedIndex: number): T[] {
  const deleted = before[deletedIndex];
  if (!deleted || current.some(item => item.id === deleted.id)) return current;

  const nextNeighbor = before.slice(deletedIndex + 1).find(item =>
    current.some(survivor => survivor.id === item.id));
  const previousNeighbor = before.slice(0, deletedIndex).reverse().find(item =>
    current.some(survivor => survivor.id === item.id));
  const insertionIndex = nextNeighbor
    ? current.findIndex(item => item.id === nextNeighbor.id)
    : previousNeighbor
      ? current.findIndex(item => item.id === previousNeighbor.id) + 1
      : Math.min(deletedIndex, current.length);
  const restored = [...current];
  restored.splice(insertionIndex, 0, deleted);
  return restored;
}

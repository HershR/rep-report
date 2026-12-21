/**
 * A name as people read it: case and extra spaces don't make two names
 * different ("Bench  press " is "bench press").
 */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

/**
 * Another item already called `name` (the one with `excludeId`, being edited,
 * doesn't count), or null. A blank name matches nothing.
 */
export function findSameName<T extends { id: string; name: string }>(
  name: string,
  items: readonly T[],
  excludeId?: string | null,
): T | null {
  const target = normalizeName(name);
  if (!target) return null;
  return (
    items.find(
      (item) => item.id !== excludeId && normalizeName(item.name) === target,
    ) ?? null
  );
}

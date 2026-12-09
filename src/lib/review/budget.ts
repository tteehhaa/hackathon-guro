export const REVIEW_DEADLINE_MS = 45_000;
export const CLIENT_REVIEW_TIMEOUT_MS = 50_000;

export function groupCountFor(count: number) {
  if (count <= 6) return 1;
  if (count <= 14) return 2;
  return 3;
}

export function splitGroups<T>(items: T[], groupCount: number): T[][] {
  if (items.length === 0) return [];
  const count = Math.max(1, Math.min(groupCount, items.length));
  const size = Math.ceil(items.length / count);
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) groups.push(items.slice(index, index + size));
  return groups;
}

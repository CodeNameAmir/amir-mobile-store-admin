import type { PaginatedResponse } from '../types/admin';

/**
 * Collects paginated records across pages up to `maxPages`, deduplicating by `getKey`.
 * Stops early if a page returns 0 items or yields 0 new unique keys (e.g., when a backend
 * ignores the `page` query parameter and keeps returning page 1).
 */
export async function collectAllPaginatedItems<T>(
  fetchPage: (page: number, pageSize: number) => Promise<PaginatedResponse<T>>,
  getKey: (item: T) => string,
  maxPages = 20
): Promise<T[]> {
  const batchSize = 100;
  const firstBatch = await fetchPage(1, batchSize);
  const byKey = new Map<string, T>();

  for (const item of firstBatch.items || []) {
    const key = getKey(item);
    if (key && !byKey.has(key)) {
      byKey.set(key, item);
    }
  }

  const rawCount = firstBatch.items?.length ?? 0;
  const inferredPages =
    rawCount > 0 && firstBatch.total > rawCount
      ? Math.ceil(firstBatch.total / rawCount)
      : 1;
  const safeTotalPages = Math.min(
    Math.max(1, firstBatch.totalPages || 1, inferredPages),
    maxPages
  );
  if (safeTotalPages <= 1 || rawCount === 0) {
    return Array.from(byKey.values());
  }

  for (let p = 2; p <= safeTotalPages; p += 1) {
    try {
      const nextBatch = await fetchPage(p, batchSize);
      const nextItems = nextBatch.items || [];
      if (nextItems.length === 0) break;

      let addedCount = 0;
      for (const item of nextItems) {
        const key = getKey(item);
        if (key && !byKey.has(key)) {
          byKey.set(key, item);
          addedCount += 1;
        }
      }

      if (addedCount === 0) {
        // Backend likely ignored `page` parameter and returned the same items again.
        break;
      }
    } catch {
      break;
    }
  }

  return Array.from(byKey.values());
}

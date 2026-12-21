type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Reads every row of a query. The API returns at most 1000 rows per request by default, so this asks
 * for ranges until a page comes back short. `page(from, to)` must apply `.range(from, to)` to the query.
 */
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>, pageSize = 1000): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < pageSize) return all;
  }
}

/**
 * Every row of a list, page by page. PostgREST answers at most `max-rows`
 * (1000 on Supabase) per request and says nothing about the rest: a board
 * that read the contacts in one request lost every contact past the
 * thousandth without a word. `page` builds the same ordered query for a
 * range; the loop stops at the first short page.
 */
export const PAGE_SIZE = 1000;

export async function readAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = PAGE_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) throw error;
    const got = data ?? [];
    rows.push(...got);
    if (got.length < pageSize) return rows;
  }
}

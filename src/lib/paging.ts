import { useEffect, useState } from "react";

export const PAGE_STEP = 50;

/** First `limit` rows, plus how many are hidden. Pure. */
export function pageSlice<T>(rows: readonly T[], limit: number): { shown: T[]; hidden: number } {
  const shown = rows.slice(0, Math.max(0, limit));
  return { shown, hidden: rows.length - shown.length };
}

/** Show the first 50 rows and grow by 50 on request. Goes back to 50 when `resetKey` changes (a new search or filter). */
export function usePaged<T>(rows: readonly T[], resetKey = "", step = PAGE_STEP) {
  const [limit, setLimit] = useState(step);
  useEffect(() => { setLimit(step); }, [resetKey, step]);
  const { shown, hidden } = pageSlice(rows, limit);
  return { shown, hidden, total: rows.length, more: () => setLimit((l) => l + step), all: () => setLimit(rows.length), step };
}

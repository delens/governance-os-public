import { matchesQuery } from "@/domain/engine/search";
import { usePaged } from "@/lib/paging";
import { useUrlQuery } from "@/lib/url-query";

/** Above this many rows a list gets a search box. */
export const FILTER_FROM = 6;

/**
 * Search plus "Show more" for a list of cards or rows. `fields` says which text of a row is searched.
 * The box starts from the address's ?q= (for example from Quick search) and goes back to the first page when the search changes.
 */
export function useFilteredList<T>(list: readonly T[], fields: (x: T) => (string | null | undefined)[], qUrl: string | undefined, step = 20) {
  const [q, setQ] = useUrlQuery(qUrl);
  const rows = list.filter((x) => matchesQuery(q, ...fields(x)));
  const paged = usePaged(rows, q, step);
  return { q, setQ, rows, paged, total: list.length, showBox: list.length > FILTER_FROM || q !== "" };
}

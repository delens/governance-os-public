import { FilterBox } from "./FilterBox";
import { ShowMore } from "./paging";

type Filtered = { q: string; setQ: (v: string) => void; rows: readonly unknown[]; total: number; showBox: boolean };

/** Search box with a "x of N" count and a no-match line, for the top of a long list. */
export function ListSearch({ f, noun }: { f: Filtered; noun: string }) {
  if (!f.showBox) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <FilterBox value={f.q} onChange={f.setQ} label={`Search ${noun}`} placeholder={`Search ${noun}`} />
      {f.q.trim() !== "" && <span className="text-xs text-muted-foreground" data-testid="list-count">{f.rows.length} of {f.total}</span>}
      {f.total > 0 && f.rows.length === 0 && <span className="text-sm text-muted-foreground" data-testid="list-no-match">No match. <button type="button" className="underline" onClick={() => f.setQ("")}>Clear the search</button></span>}
    </div>
  );
}

/** "Show 20 more" under a filtered list. */
export function ListMore({ f, noun }: { f: { paged: Parameters<typeof ShowMore>[0]["paged"] }; noun: string }) {
  return <ShowMore paged={f.paged} noun={noun} />;
}

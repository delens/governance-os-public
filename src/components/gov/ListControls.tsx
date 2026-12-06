import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { Download } from "lucide-react";
import { FilterBox } from "./FilterBox";
import { ShowMore } from "./paging";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { download } from "@/lib/gov-utils";
import type { FacetOption } from "@/lib/list-facets";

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

export function FacetSelect({ label, value, onChange, options, testId }: {
  label: string; value: string; onChange: (v: string) => void; options: FacetOption[]; testId: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-[12rem] text-xs" aria-label={label} data-testid={testId}><SelectValue /></SelectTrigger>
      <SelectContent>{options.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export function DownloadCsvButton({ fileName, csv, disabled, testId, className, label = "Download spreadsheet" }: {
  fileName: string; csv: string; disabled?: boolean; testId: string; className?: string; label?: string;
}) {
  return (
    <Button type="button" size="sm" variant="outline" className={cn("h-9 text-xs", className)} disabled={disabled} data-testid={testId}
      onClick={() => download(fileName, csv, "text/csv;charset=utf-8")}>
      <Download className="h-4 w-4" />{label}
    </Button>
  );
}

/** Search, optional owner/status filters, a count when the list is narrowed, and a spreadsheet download. */
export function ListTools({ f, noun, total, children, fileName, csv, testId }: {
  f: Filtered; noun: string; total: number; children?: ReactNode; fileName: string; csv: string; testId: string;
}) {
  const narrowed = f.q.trim() !== "" || f.rows.length !== total;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/20 p-2">
      {f.showBox && <FilterBox value={f.q} onChange={f.setQ} label={`Search ${noun}`} placeholder={`Search ${noun}`} />}
      {children}
      {narrowed && <span className="text-xs text-muted-foreground" data-testid="list-count">{f.rows.length} of {total}</span>}
      {total > 0 && f.rows.length === 0 && (
        <span className="text-sm text-muted-foreground" data-testid="list-no-match">No match. <button type="button" className="underline" onClick={() => f.setQ("")}>Clear the search</button></span>
      )}
      <DownloadCsvButton fileName={fileName} csv={csv} disabled={total === 0} testId={testId} />
    </div>
  );
}

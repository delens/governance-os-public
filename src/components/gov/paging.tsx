import { Button } from "@/components/ui/button";

/** "Show 50 more" and "Show all N" under a long list. Renders nothing when everything is shown. */
export function ShowMore({ paged, noun = "rows" }: { paged: { shown: readonly unknown[]; hidden: number; total: number; more: () => void; all: () => void; step: number }; noun?: string }) {
  if (paged.hidden <= 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs text-muted-foreground print:hidden">
      <span>Showing {paged.shown.length} of {paged.total} {noun}</span>
      <Button type="button" size="sm" variant="outline" onClick={paged.more}>Show {Math.min(paged.step, paged.hidden)} more</Button>
      <Button type="button" size="sm" variant="ghost" onClick={paged.all}>Show all {paged.total}</Button>
    </div>
  );
}

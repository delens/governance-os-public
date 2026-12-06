import { cn } from "@/lib/utils";
import type { ViewMode } from "@/lib/view-mode";

/** Two buttons: read-first cards, or a table with the comparison columns and quick editing. Hidden on phones. */
export function ViewToggle({ mode, onChange, testId }: { mode: ViewMode; onChange: (v: ViewMode) => void; testId?: string }) {
  return (
    <div className="hidden w-fit rounded-lg border bg-muted/50 p-1 text-xs sm:inline-flex print:hidden" role="group" aria-label="View" data-testid={testId}>
      {([["cards", "Cards"], ["table", "Table and quick edit"]] as const).map(([k, l]) => (
        <button key={k} type="button" aria-pressed={mode === k} onClick={() => onChange(k)} className={cn("rounded-md px-3 py-1.5 font-medium transition-[color,background-color,box-shadow]", mode === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:bg-background/60 hover:text-foreground")}>{l}</button>
      ))}
    </div>
  );
}

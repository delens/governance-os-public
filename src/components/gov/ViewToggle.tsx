import { cn } from "@/lib/utils";
import type { ViewMode } from "@/lib/view-mode";

/** Two buttons: read-first cards, or a table with the comparison columns and quick editing. Hidden on phones. */
export function ViewToggle({ mode, onChange, testId }: { mode: ViewMode; onChange: (v: ViewMode) => void; testId?: string }) {
  return (
    <div className="hidden w-fit rounded-md border p-0.5 text-xs sm:inline-flex print:hidden" role="group" aria-label="View" data-testid={testId}>
      {([["cards", "Cards"], ["table", "Table and quick edit"]] as const).map(([k, l]) => (
        <button key={k} type="button" aria-pressed={mode === k} onClick={() => onChange(k)} className={cn("rounded px-3 py-1 font-medium", mode === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>{l}</button>
      ))}
    </div>
  );
}

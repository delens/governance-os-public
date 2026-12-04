import { fieldCount, type UpdatePlan } from "@/domain/engine/update-plan";

/**
 * The opt-in for changing records that already exist. Off by default: the importer only adds. When on, each matched
 * record shows the fields that would change, old value to new. An empty cell in the sheet never clears a field.
 */
export function UpdateOptIn({ updates, unchanged, on, onChange, noun, testId }: { updates: UpdatePlan[]; unchanged: number; on: boolean; onChange: (v: boolean) => void; noun: string; testId: string }) {
  if (updates.length + unchanged === 0) return null;
  const shown = updates.slice(0, 10);
  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-3 text-xs" data-testid={testId}>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-0.5 h-4 w-4" checked={on} onChange={(e) => onChange(e.target.checked)} data-testid={`${testId}-toggle`} />
        <span>
          <span className="font-semibold">Update existing {noun}</span> that match by name.{" "}
          <span className="text-muted-foreground">
            {updates.length} {updates.length === 1 ? "differs" : "differ"} from your sheet ({fieldCount(updates)} {fieldCount(updates) === 1 ? "field" : "fields"}); {unchanged} already {unchanged === 1 ? "matches" : "match"}.
            {" "}Only columns that are in your sheet and filled in are compared; an empty cell never clears a field, and a value that is not recognised keeps the old one. {on ? "Updating is on: adding will also change these records." : "Leave this off to add new rows only."}
          </span>
        </span>
      </label>
      {on && updates.length > 0 && (
        <ul className="space-y-1" data-testid={`${testId}-changes`}>
          {shown.map((u) => (
            <li key={u.id}>
              <span className="font-medium">{u.name}</span> <span className="text-muted-foreground">(row {u.row})</span>
              <ul className="ml-4 list-disc">
                {u.changes.map((c, i) => <li key={i}><span className="text-muted-foreground">{c.column}:</span> {c.from} <span aria-hidden>→</span><span className="sr-only">to</span> <span className="font-medium">{c.to}</span></li>)}
              </ul>
            </li>
          ))}
          {updates.length > shown.length && <li className="text-muted-foreground">and {updates.length - shown.length} more.</li>}
        </ul>
      )}
    </div>
  );
}

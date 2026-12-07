import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FieldHelp } from "@/components/gov/help";
import { CommitInput } from "@/components/gov/ui";
import { Button } from "@/components/ui/button";
import { Plus, X } from "lucide-react";
import { NIS2_ANSWERS, NIS2_MEASURES, type DataSystem, type Nis2Answer, type Nis2MeasureField, type SystemSupplier } from "@/domain/types";
import { measureAnswer, measureGaps, supplierReview } from "@/domain/engine/nis2";
import { nis2Concerns } from "@/domain/engine/registers";

/**
 * The short Article 21 checklist for one system that may be in NIS2 scope. Each line is yes, no or not known.
 * Backup and restore is answered by the restore test above it, so it is shown here but not asked twice.
 */
export function Nis2Measures({ s, onAnswer, onSuppliers }: { s: DataSystem; onAnswer: (field: Nis2MeasureField, v: Nis2Answer) => void; onSuppliers: (list: SystemSupplier[]) => void }) {
  if (s.nis2Status !== "may-be-in-scope") {
    return <p className="text-xs text-muted-foreground sm:col-span-3" data-testid="nis2-measures-off">Set NIS2 to "May be in scope" to answer the Article 21 security questions for this system.</p>;
  }
  const concerns = nis2Concerns(s);
  const backupOk = !concerns.some((c) => c !== "no owner");
  const open = measureGaps(s).length;
  return (
    <div className="space-y-2 sm:col-span-3" data-testid="nis2-measures">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">NIS2 Article 21 measures</p>
        <Badge variant={open ? "warning" : "secondary"} className="text-xs font-normal">{open ? `${open} to confirm` : "All confirmed"}</Badge>
      </div>
      <FieldHelp>Answer for this system only. Not known counts as not done until someone checks. Backup and restore comes from the restore test above.</FieldHelp>
      <ul className="grid gap-2 sm:grid-cols-2">
        <li className="flex items-start justify-between gap-3 rounded-md border bg-card p-2" data-testid="nis2-measure-backup">
          <span className="min-w-0"><span className="font-medium">Backup and restore</span><br /><span className="text-muted-foreground">Restore tested in the last 12 months.</span></span>
          <span className={cn("shrink-0 pt-1 font-medium", backupOk ? "text-success" : "text-destructive")}>{backupOk ? "Yes" : "No"}</span>
        </li>
        {NIS2_MEASURES.map((x) => {
          const v = measureAnswer(s, x.field);
          return (
            <li key={x.field} className="flex items-start justify-between gap-3 rounded-md border bg-card p-2" data-testid="nis2-measure">
              <span className="min-w-0"><span className="font-medium">{x.label}</span><br /><span className="text-muted-foreground">{x.ask}</span></span>
              <Select value={v} onValueChange={(a) => onAnswer(x.field, a as Nis2Answer)}>
                <SelectTrigger className={cn("h-8 w-28 shrink-0 text-xs", v === "no" && "border-destructive/60", v === "unknown" && "border-warning/60")} aria-label={`${x.label} for ${s.name}`}><SelectValue /></SelectTrigger>
                <SelectContent>{NIS2_ANSWERS.map((a) => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectContent>
              </Select>
            </li>
          );
        })}
      </ul>
      <div className="space-y-1.5 pt-1" data-testid="nis2-suppliers">
        <p className="text-sm font-medium">Suppliers of this system</p>
        <FieldHelp>The software vendor, hosting or maintenance provider. Write down when you last checked how each one secures the system (a questionnaire, a certificate or an audit). A check older than 12 months counts as not done.</FieldHelp>
        {(s.suppliers ?? []).map((x, i) => {
          const st = supplierReview(x);
          return (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_auto_auto]" data-testid="nis2-supplier">
              <div className="space-y-0.5"><span className="text-xs text-muted-foreground">Supplier</span><CommitInput value={x.name} label={`Supplier ${i + 1} of ${s.name}`} placeholder="e.g. SAP SE" onCommit={(v) => onSuppliers((s.suppliers ?? []).map((y, j) => (j === i ? { ...y, name: v.trim() } : y)))} /></div>
              <div className="space-y-0.5"><span className="text-xs text-muted-foreground">Security reviewed on</span><CommitInput type="date" value={x.securityReviewedOn ?? ""} label={`Security review date of ${x.name || `supplier ${i + 1}`} for ${s.name}`} className={cn(st !== "reviewed" && "border-warning/60")} onCommit={(v) => onSuppliers((s.suppliers ?? []).map((y, j) => { if (j !== i) return y; const { securityReviewedOn: _drop, ...rest } = y; return v ? { ...rest, securityReviewedOn: v } : rest; }))} /></div>
              <span className={cn("pb-2 text-xs", st === "reviewed" ? "text-success" : "text-warning-foreground")}>{st === "reviewed" ? "Reviewed" : st === "never" ? "Not reviewed" : "Over 12 months"}</span>
              <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={`Remove supplier ${x.name || i + 1} from ${s.name}`} onClick={() => onSuppliers((s.suppliers ?? []).filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
            </div>
          );
        })}
        <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => onSuppliers([...(s.suppliers ?? []), { name: "" }])}><Plus className="h-3.5 w-3.5" />Add supplier</Button>
      </div>
    </div>
  );
}

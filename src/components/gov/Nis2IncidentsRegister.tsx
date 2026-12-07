import { Plus } from "lucide-react";
import { CommitInput, OverflowMenu } from "@/components/gov/ui";
import { EmptyState, FieldHelp } from "@/components/gov/help";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import type { Nis2Incident } from "@/domain/types";
import { incidentGaps, incidentOverdue, incidentSteps, newNis2Incident, nis2Incidents, whenMs, type StepStatus } from "@/domain/engine/nis2";
import { REGISTER_CSV, csvFileName } from "@/domain/engine/sheet-export";
import { useFilteredList } from "@/lib/filtered-list";
import { ListMore, ListTools } from "@/components/gov/ListControls";
import { Field, ReadFirstCard } from "@/components/gov/ReadFirst";
import { IdChips } from "@/components/gov/IdChips";

const fmt = (ms: number | null): string => (ms === null ? "not set" : new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }));

/** One line on where a report stands: sent, sent late, overdue, due or not needed. */
function stepText(s: StepStatus): string {
  const done = s.doneOn ? fmt(whenMs(s.doneOn)) : "";
  switch (s.state) {
    case "not-required": return s.doneOn ? `Sent ${done}` : "Not needed";
    case "done": return `Sent ${done}, on time`;
    case "done-late": return `Sent ${done}, after the deadline of ${fmt(s.due)}`;
    case "overdue": return `Overdue: was due ${fmt(s.due)}`;
    default: return `Due ${fmt(s.due)}`;
  }
}

/**
 * NIS2 incident register. A significant incident has three reports to your national authority, counted from the moment
 * you detected it: an early warning within 24 hours, a notification within 72 hours and a final report within one month.
 */
export function Nis2IncidentsRegister({ q }: { q?: string | undefined }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const list = nis2Incidents(m);
  const upd = (id: string, fn: (x: Nis2Incident) => void) => edit((x) => { const t = (x.nis2Incidents ?? []).find((e) => e.id === id); if (t) fn(t); });
  const add = () => edit((x) => { x.nis2Incidents = [...(x.nis2Incidents ?? []), newNis2Incident()]; });
  const remove = (id: string) => edit((x) => { x.nis2Incidents = (x.nis2Incidents ?? []).filter((e) => e.id !== id); });
  const sysName = (id: string) => m.systems.find((s) => s.id === id)?.name ?? id;
  const f = useFilteredList(list, (x) => [x.title, x.significant ? "significant" : "minor", ...x.systemIds.map(sysName)], q);
  const significant = list.filter((i) => i.significant).length;
  const late = list.filter((i) => incidentOverdue(i).length > 0).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-muted-foreground">Security incidents on your systems. NIS2 asks you to report a <span className="font-medium text-foreground">significant</span> incident to your national authority three times, counted from when you detected it: an early warning within 24 hours, a notification within 72 hours and a final report within one month. Mark an incident significant when it seriously disrupts a service or harms others. This is your own judgement, not legal advice.</p>
        <Button size="sm" onClick={add}><Plus className="h-4 w-4" />Add incident</Button>
      </div>
      {list.length > 0 && (
        <div className={cn("rounded-md border p-3 text-xs", late ? "border-destructive/50 bg-destructive/5" : "border-success/40 bg-success/5")} data-testid="incident-checks">
          <p className="font-medium">{list.length} incident{list.length === 1 ? "" : "s"} · {significant} significant · {late ? `${late} past a reporting deadline` : "none past a reporting deadline"}</p>
          {late > 0 && <p className="mt-1">An overdue report turns the NIS2 light red in the committee pack.</p>}
        </div>
      )}
      <ListTools f={f} noun="incidents" total={list.length} fileName={csvFileName(m, "nis2-incidents")} csv={REGISTER_CSV.incidents.build(m)} testId="export-incidents" />
      {list.length === 0 && <EmptyState title="No incidents recorded" body="When a security incident hits one of your systems, record it here with the date you detected it. If it is significant, the three report dates start counting from that moment." action={<Button onClick={add}><Plus className="h-4 w-4" />Add incident</Button>} />}
      {f.paged.shown.map((i: Nis2Incident) => {
        const steps = incidentSteps(i);
        const overdue = steps.some((s) => s.state === "overdue");
        return (
          <ReadFirstCard key={i.id} testId="incident-row" title={i.title}
            badge={<><Badge variant={overdue ? "destructive" : i.significant ? "secondary" : "outline"} className="whitespace-nowrap text-xs">{overdue ? "Report overdue" : i.significant ? "Significant" : "Minor"}</Badge></>}
            menu={<OverflowMenu label={`Actions for ${i.title}`} items={[{ label: "Delete incident", destructive: true, onClick: () => remove(i.id) }]} />}
            facts={[
              ["Detected", fmt(whenMs(i.detectedOn)), whenMs(i.detectedOn) === null],
              ["Systems", i.systemIds.length ? i.systemIds.map(sysName).join(", ") : "None named", !i.systemIds.length],
              ...(i.significant ? steps.map((s): [string, string, boolean] => [`${s.label} (within ${s.deadline})`, stepText(s), s.state === "overdue"]) : [["Reports", "None needed: not significant", false] as [string, string, boolean]]),
            ]}
            gaps={incidentGaps(i)} description="NIS2 incident. Each field saves when you leave it.">
            <Field label="What happened" className="sm:col-span-2"><CommitInput label={`Incident ${i.id}`} value={i.title} onCommit={(v) => upd(i.id, (t) => { t.title = v || t.title; })} /></Field>
            <Field label="Detected on"><CommitInput type="datetime-local" label={`Detected on for ${i.title}`} value={i.detectedOn.length === 10 ? `${i.detectedOn}T00:00` : i.detectedOn} onCommit={(v) => upd(i.id, (t) => { t.detectedOn = v; })} /><FieldHelp>The moment you became aware of it. The three deadlines count from here.</FieldHelp></Field>
            <Field label="Significant incident">
              <label className="flex items-center gap-2 pt-1"><Switch checked={i.significant} onCheckedChange={(v) => upd(i.id, (t) => { t.significant = v; })} aria-label={`Significant: ${i.title}`} />{i.significant ? "Yes, it must be reported" : "No, minor"}</label>
            </Field>
            <Field label="Systems affected" className="sm:col-span-2"><IdChips label={i.title} ids={i.systemIds} options={m.systems} addLabel="Add system" onChange={(ids) => upd(i.id, (t) => { t.systemIds = ids; })} /></Field>
            <Field label="Early warning sent (within 24 hours)"><CommitInput type="datetime-local" label={`Early warning date for ${i.title}`} value={i.earlyWarningOn.length === 10 ? `${i.earlyWarningOn}T00:00` : i.earlyWarningOn} onCommit={(v) => upd(i.id, (t) => { t.earlyWarningOn = v; })} /></Field>
            <Field label="Notification sent (within 72 hours)"><CommitInput type="datetime-local" label={`Notification date for ${i.title}`} value={i.notifiedOn.length === 10 ? `${i.notifiedOn}T00:00` : i.notifiedOn} onCommit={(v) => upd(i.id, (t) => { t.notifiedOn = v; })} /></Field>
            <Field label="Final report sent (within 1 month)"><CommitInput type="datetime-local" label={`Final report date for ${i.title}`} value={i.finalReportOn.length === 10 ? `${i.finalReportOn}T00:00` : i.finalReportOn} onCommit={(v) => upd(i.id, (t) => { t.finalReportOn = v; })} /></Field>
          </ReadFirstCard>
        );
      })}
      <ListMore f={f} noun="incidents" />
    </div>
  );
}

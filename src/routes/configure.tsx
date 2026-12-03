import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { CommitInput, MissionSelect, OverflowMenu, PageHeader, RagDot, RoleSelect, SevBadge } from "@/components/gov/ui";
import { tabSearch } from "@/lib/gov-utils";
import { Sparkline } from "@/components/gov/charts";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { EmptyState } from "@/components/gov/help";
import { StarterRolesOffer } from "@/components/gov/StarterRolesOffer";
import { NewKpiDialog, NewWorkflowDialog } from "@/components/gov/Creators";
import { totalSla, workflowWarnings } from "@/domain/engine/workflow";
import { kpiCurrent, kpiRag } from "@/domain/engine/metrics";
import { derivedMissionForControl, derivedMissionForKpi, missionForControl, missionForKpi } from "@/domain/engine/links";
import { defaultRoleIds, getRole, isVacant, needsPerson, COMPLIANCE_WINDOW_HOURS } from "@/domain/engine/helpers";
import type { Control, DQDimension, DQRule, ModelState, Workflow, WorkflowStep } from "@/domain/types";
import { DQ_DIMENSIONS, CONTROL_FREQUENCIES } from "@/domain/types";
import { cdesWithoutRule, ownershipFindings, ruleCoveragePct, toleranceFindings } from "@/domain/engine/dq";

export const Route = createFileRoute("/configure")({
  validateSearch: tabSearch,
  head: () => ({ meta: [
    { title: "Controls & KPIs · Governance OS" },
    { name: "description", content: "Configure governance workflows, controls and KPIs for Halvard Group." },
    { property: "og:title", content: "Controls & KPIs · Governance OS" },
    { property: "og:description", content: "Configure governance workflows, controls and KPIs for Halvard Group." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Configure,
});

const TABS = ["workflows", "rules", "controls", "kpis"] as const;

function Configure() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const current = TABS.includes(tab as (typeof TABS)[number]) ? tab! : "workflows";
  return (
    <div className="space-y-4">
      <PageHeader title="Controls & KPIs" desc="Turn the design into operating procedures: workflows with SLAs and escalation, a DQ rule library linked to CDEs, the control framework and KPIs." />
      <StarterRolesOffer />
      <Tabs value={current} onValueChange={(v) => void navigate({ search: { tab: v }, replace: true })}>
        <TabsList>
          <TabsTrigger value="workflows">Workflows</TabsTrigger>
          <TabsTrigger value="rules">DQ rules</TabsTrigger>
          <TabsTrigger value="controls">Controls</TabsTrigger>
          <TabsTrigger value="kpis">KPIs</TabsTrigger>
        </TabsList>
        <TabsContent value="workflows"><WorkflowsTab /></TabsContent>
        <TabsContent value="rules"><RulesTab /></TabsContent>
        <TabsContent value="controls"><ControlsTab /></TabsContent>
        <TabsContent value="kpis"><KpisTab /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------- Workflows ---------- */

function WorkflowsTab() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [sel, setSel] = useState(m.workflows[0]?.id ?? "");
  const wf = m.workflows.find((w) => w.id === sel) ?? m.workflows[0];
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!wf) return (
    <>
      <EmptyState title="No workflows yet" body="A workflow is the path a request takes, such as approving a new definition, with a deadline for each step."
        action={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" />Create a workflow</Button>} hint="You get three starter steps to edit." />
      <NewWorkflowDialog open={creating} onClose={() => setCreating(false)} onCreated={setSel} />
    </>
  );
  const proc = m.processes.find((p) => p.id === wf.processId);
  const warnings = workflowWarnings(m, wf);
  const attention = warnings.filter((w) => w.severity === "critical" || w.severity === "high" || w.severity === "medium");
  const tot = totalSla(wf);
  const updWf = (fn: (w: Workflow) => void) => edit((x) => { const t = x.workflows.find((w) => w.id === wf.id); if (t) fn(t); });
  const updStep = (sid: string, fn: (s: WorkflowStep) => void) => updWf((w) => { const s = w.steps.find((y) => y.id === sid); if (s) fn(s); });
  const move = (i: number, d: -1 | 1) => updWf((w) => { const j = i + d; if (j < 0 || j >= w.steps.length) return; [w.steps[i], w.steps[j]] = [w.steps[j]!, w.steps[i]!]; });
  const addStep = () => {
    const d = defaultRoleIds(m);
    updWf((w) => { w.steps.push({ id: `s-${Date.now()}`, name: "New step", roleId: d.owner, slaHours: 24, ...(d.escalation && d.escalation !== d.owner ? { escalationRoleId: d.escalation, escalateAfterHours: 36 } : {}) }); });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <div className="self-start rounded-lg border bg-card">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Workflows</h2>
        </div>
        <div className="p-1.5">
          {m.workflows.map((w) => {
            const ws = workflowWarnings(m, w);
            const worst = ws.some((x) => x.severity === "critical") ? "red" : ws.some((x) => x.severity === "high" || x.severity === "medium") ? "amber" : "green";
            return (
              <button key={w.id} type="button" onClick={() => setSel(w.id)} className={cn("flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted", w.id === wf.id && "bg-muted font-medium")}>
                <RagDot rag={worst} /><span className="flex-1 truncate">{w.name}</span>
              </button>
            );
          })}
        </div>
        <div className="border-t p-1.5">
          <Button variant="outline" size="sm" className="w-full justify-start text-xs" onClick={() => setCreating(true)}><Plus className="h-3.5 w-3.5" />New workflow</Button>
        </div>
      </div>
      <NewWorkflowDialog open={creating} onClose={() => setCreating(false)} onCreated={setSel} />
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete the workflow “{wf.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Its steps and deadlines are removed. Stress-tests on {proc?.name ?? "this process"} will then flag a missing workflow.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => { edit((x) => { x.workflows = x.workflows.filter((w) => w.id !== wf.id); }); setSel(""); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div className="min-w-0 space-y-4">
        {attention.length > 0 && (
          <div className="rounded-lg border bg-card px-4 py-3">
            <div className="text-sm font-medium">Needs attention ({attention.length})</div>
            <ul className="mt-2 space-y-1.5 text-sm">
              {attention.map((w, k) => (
                <li key={k} className="flex items-start gap-2">
                  <SevBadge s={w.severity} />
                  <span className="text-muted-foreground">{w.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="rounded-lg border bg-card">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold">{wf.name}</h2>
              <div className="text-xs text-muted-foreground">{proc?.name}{proc?.regulatory && " · compliance-critical process"} · End-to-end SLA <span className={cn("font-mono font-semibold", proc?.regulatory && tot > COMPLIANCE_WINDOW_HOURS && "text-destructive")}>{tot}h</span>{proc?.regulatory && ` / ${COMPLIANCE_WINDOW_HOURS}h window`}</div>
            </div>
            <OverflowMenu label="Workflow actions" items={[
              { label: "Add a step", onClick: addStep, disabled: !m.roles.length },
              { label: "Delete workflow", onClick: () => setConfirmDelete(true), destructive: true },
            ]} />
          </div>
          <div className="overflow-x-auto p-4">
            <div className="flex min-w-max items-stretch gap-1">
              {wf.steps.map((s, i) => {
                const role = getRole(m, s.roleId);
                const vacant = isVacant(role);
                const unnamed = needsPerson(role) && role?.template;
                return (
                  <div key={s.id} className="flex items-center gap-1">
                    <div className={cn("group relative w-60 space-y-2 rounded-lg border bg-background p-3")}>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
                        <CommitInput value={s.name} className="h-7 flex-1 font-medium" onCommit={(v) => updStep(s.id, (t) => { t.name = v || t.name; })} />
                        <div className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                          <OverflowMenu label={`Actions for ${s.name}`} items={[
                            { label: "Move earlier", onClick: () => move(i, -1), disabled: i === 0 },
                            { label: "Move later", onClick: () => move(i, 1), disabled: i === wf.steps.length - 1 },
                            { label: "Remove step", onClick: () => updWf((w) => { w.steps = w.steps.filter((y) => y.id !== s.id); }), disabled: wf.steps.length <= 1, destructive: true },
                          ]} />
                        </div>
                      </div>
                      {vacant && <span className="inline-flex rounded-full border border-destructive/30 bg-destructive/5 px-2 py-0.5 text-[10px] font-medium text-destructive">Vacant owner</span>}
                      {unnamed && !vacant && <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">Assign a person</span>}
                      <div><Label className="text-[11px] text-muted-foreground">Owner</Label><RoleSelect m={m} value={s.roleId} label={`Owner for ${s.name}`} onChange={(v) => v && updStep(s.id, (t) => { t.roleId = v; })} /></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><Label className="text-[11px] text-muted-foreground">SLA (h)</Label><CommitInput type="number" min={1} value={s.slaHours} onCommit={(v) => updStep(s.id, (t) => { t.slaHours = Math.max(1, Number(v) || 1); })} /></div>
                        <div><Label className="text-[11px] text-muted-foreground">Escalate after (h)</Label><CommitInput type="number" min={1} value={s.escalateAfterHours ?? ""} placeholder="—" onCommit={(v) => updStep(s.id, (t) => { if (v) t.escalateAfterHours = Math.max(1, Number(v) || 1); else delete t.escalateAfterHours; })} /></div>
                      </div>
                      <div><Label className="text-[11px] text-muted-foreground">Escalation to</Label><RoleSelect m={m} value={s.escalationRoleId} allowNone label={`Escalation for ${s.name}`} onChange={(v) => updStep(s.id, (t) => { if (v) { t.escalationRoleId = v; t.escalateAfterHours ??= t.slaHours; } else { delete t.escalationRoleId; delete t.escalateAfterHours; } })} /></div>
                    </div>
                    {i < wf.steps.length - 1 && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                  </div>
                );
              })}
              <button type="button" disabled={!m.roles.length} title={m.roles.length ? undefined : "Add a role on the Operating model page first"} onClick={addStep} className="flex w-36 shrink-0 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-muted/50 disabled:opacity-50">
                <Plus className="mr-1 h-3.5 w-3.5" />Add step
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Controls ---------- */

function newControl(x: ModelState) {
  const proc = x.processes[0]?.id ?? "";
  x.controls.push({ id: `c-${Date.now()}`, name: "New control", type: "detective", frequency: "Monthly", ownerRoleId: defaultRoleIds(x).owner, linkedProcessId: proc, ...(proc ? {} : { missionId: "decide" }) });
}

function ControlsTab() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const upd = (id: string, fn: (c: Control) => void) => edit((x) => { const t = x.controls.find((c) => c.id === id); if (t) fn(t); });
  const unlinked = m.controls.filter((c) => !missionForControl(c));
  return (
    <div className="space-y-4">
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between pb-2">
        <CardTitle className="text-sm">Control framework ({m.controls.length})</CardTitle>
        <Button size="sm" disabled={!m.roles.length} title={m.roles.length ? undefined : "Add a role on the Operating model page first"} onClick={() => edit((x) => { newControl(x); })}><Plus className="h-4 w-4" />Add control</Button>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {m.controls.length === 0 ? (
          <EmptyState title="No controls yet" body="A control is a routine check that stops or catches a problem, such as a monthly review that every critical data element still has an owner."
            action={<Button disabled={!m.roles.length} title={m.roles.length ? undefined : "Add a role on the Operating model page first"} onClick={() => edit((x) => { newControl(x); })}><Plus className="h-4 w-4" />Add a control</Button>} />
        ) : (
        <Table className="min-w-[900px]">
          <TableHeader><TableRow><TableHead>Control</TableHead><TableHead>Type</TableHead><TableHead>Frequency</TableHead><TableHead className="w-56">Owner</TableHead><TableHead>Process</TableHead><TableHead>Mission</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {m.controls.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="min-w-52"><CommitInput value={c.name} onCommit={(v) => upd(c.id, (t) => { t.name = v || t.name; })} /></TableCell>
                <TableCell>
                  <Select value={c.type} onValueChange={(v) => upd(c.id, (t) => { t.type = v as Control["type"]; })}>
                    <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="preventive">Preventive</SelectItem><SelectItem value="detective">Detective</SelectItem><SelectItem value="corrective">Corrective</SelectItem></SelectContent>
                  </Select>
                </TableCell>
                <TableCell><Select value={c.frequency} onValueChange={(v) => upd(c.id, (t) => { t.frequency = v; })}>
                  <SelectTrigger className="h-8 w-36 text-xs" aria-label={`Frequency of ${c.name}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{(CONTROL_FREQUENCIES.includes(c.frequency as never) ? CONTROL_FREQUENCIES : [c.frequency, ...CONTROL_FREQUENCIES]).map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
                </Select></TableCell>
                <TableCell><RoleSelect m={m} value={c.ownerRoleId} className={isVacant(getRole(m, c.ownerRoleId)) ? "border-destructive" : undefined} onChange={(v) => v && upd(c.id, (t) => { t.ownerRoleId = v; })} /></TableCell>
                <TableCell>
                  <Select value={c.linkedProcessId} onValueChange={(v) => upd(c.id, (t) => { t.linkedProcessId = v; })}>
                    <SelectTrigger className="h-8 w-48 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{m.processes.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                  </Select>
                </TableCell>
                <TableCell><MissionSelect label={`Mission for ${c.name}`} value={c.missionId} autoLabel={derivedMissionForControl(c)?.short} className={!missionForControl(c) ? "border-warning" : undefined} onChange={(v) => upd(c.id, (t) => { if (v) t.missionId = v; else delete t.missionId; })} /></TableCell>
                <TableCell><OverflowMenu label={`Actions for ${c.name}`} items={[{ label: "Delete control", onClick: () => edit((x) => { x.controls = x.controls.filter((y) => y.id !== c.id); }), destructive: true }]} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        )}
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
          <Badge variant="outline">{m.controls.filter((c) => c.type === "preventive").length} preventive</Badge>
          <Badge variant="outline">{m.controls.filter((c) => c.type === "detective").length} detective</Badge>
          <Badge variant="outline">{m.controls.filter((c) => c.type === "corrective").length} corrective</Badge>
          {m.processes.filter((p) => !m.controls.some((c) => c.linkedProcessId === p.id)).map((p) => <Badge key={p.id} variant="destructive">No control on {p.name}</Badge>)}
        </div>
        {unlinked.length > 0 && <section aria-label="Controls without a mission" className="mt-3 space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3">
          <h3 className="text-sm font-medium">Controls without a mission</h3>
          <p className="text-xs text-muted-foreground">Pick a mission for each control so it appears in Mission coverage.</p>
          <ul className="divide-y">
            {unlinked.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0 break-words">{c.name}</span>
              <MissionSelect label={`Link control ${c.name} to a mission`} value={c.missionId} onChange={(v) => upd(c.id, (t) => { if (v) t.missionId = v; else delete t.missionId; })} />
            </li>)}
          </ul>
        </section>}
      </CardContent>
    </Card>
    <div className="grid gap-4 xl:grid-cols-2">
      <OwnershipPanel />
      <Card><CardContent className="space-y-2 p-4 text-sm"><div className="font-medium">AI training data</div><p className="text-muted-foreground">Screening of datasets used by AI systems lives on the Responsible use page, next to the ethics reviews.</p><Button asChild size="sm" variant="outline"><Link to="/protect">Open Responsible use</Link></Button></CardContent></Card>
    </div>
    </div>
  );
}

/* ---------- KPIs ---------- */

function KpisTab() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [adding, setAdding] = useState(false);
  const unlinked = m.kpis.filter((k) => !missionForKpi(k));
  if (m.kpis.length === 0) return (
    <>
      <EmptyState title="No measures yet" body="A measure is a number you track to see whether governance is working, for example the share of critical data with a named owner."
        action={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add a measure</Button>} />
      <NewKpiDialog open={adding} onClose={() => setAdding(false)} />
    </>
  );
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2"><CardTitle className="text-sm">KPIs — values marked "live" are computed from the model</CardTitle><Button size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add a measure</Button></CardHeader>
      <CardContent className="overflow-x-auto">
        <Table className="min-w-[900px]">
          <TableHeader><TableRow><TableHead /><TableHead>KPI</TableHead><TableHead>Mission</TableHead><TableHead>Formula</TableHead><TableHead>Current</TableHead><TableHead>Target</TableHead><TableHead>Trend</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {m.kpis.map((k) => (
              <TableRow key={k.id}>
                <TableCell><RagDot rag={kpiRag(m, k)} /></TableCell>
                <TableCell><CommitInput className="min-w-40 font-medium" value={k.name} onCommit={(v) => edit((x) => { const t = x.kpis.find((y) => y.id === k.id); if (t && v.trim()) t.name = v.trim(); })} /></TableCell>
                <TableCell><MissionSelect label={`Mission for ${k.name}`} value={k.missionId} autoLabel={derivedMissionForKpi(k)?.short} className={!missionForKpi(k) ? "border-warning" : undefined} onChange={(v) => edit((x) => { const t = x.kpis.find((y) => y.id === k.id); if (!t) return; if (v) t.missionId = v; else delete t.missionId; })} /></TableCell>
                <TableCell className="text-xs text-muted-foreground">{k.formula}</TableCell>
                <TableCell className="font-mono text-sm">
                  {k.metric ? <>{kpiCurrent(m, k)} <span className="text-xs text-muted-foreground">{k.unit}</span> <Badge variant="secondary" className="ml-1 text-[10px]">live</Badge></>
                    : <CommitInput type="number" className="w-24" value={k.current} onCommit={(v) => edit((x) => { x.kpis.find((y) => y.id === k.id)!.current = Number(v) || 0; })} />}
                </TableCell>
                <TableCell><div className="flex items-center gap-1"><span className="text-xs text-muted-foreground">{k.direction === "higher" ? "≥" : "≤"}</span><CommitInput type="number" className="w-20" value={k.target} onCommit={(v) => edit((x) => { x.kpis.find((y) => y.id === k.id)!.target = Number(v) || 0; })} /><span className="text-xs text-muted-foreground">{k.unit}</span></div></TableCell>
                <TableCell><Sparkline values={[...k.history, kpiCurrent(m, k)]} /></TableCell>
                <TableCell><OverflowMenu label={`Actions for ${k.name}`} items={[{ label: "Delete measure", onClick: () => edit((x) => { x.kpis = x.kpis.filter((y) => y.id !== k.id); }), destructive: true }]} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {unlinked.length > 0 && <section aria-label="Measures without a mission" className="mt-3 space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3">
          <h3 className="text-sm font-medium">Measures without a mission</h3>
          <p className="text-xs text-muted-foreground">Pick a mission for each measure so it appears in Mission coverage.</p>
          <ul className="divide-y">
            {unlinked.map((k) => <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0 break-words">{k.name}</span>
              <MissionSelect label={`Link measure ${k.name} to a mission`} value={k.missionId} onChange={(v) => edit((x) => { const t = x.kpis.find((y) => y.id === k.id); if (!t) return; if (v) t.missionId = v; else delete t.missionId; })} />
            </li>)}
          </ul>
        </section>}
      </CardContent>
      <NewKpiDialog open={adding} onClose={() => setAdding(false)} />
    </Card>
  );
}

/* ---------- DQ rules ---------- */

function RulesTab() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [dim, setDim] = useState<"all" | DQDimension>("all");
  const upd = (id: string, fn: (r: DQRule) => void) => edit((x) => { const t = x.dqRules.find((r) => r.id === id); if (t) fn(t); });
  const rules = dim === "all" ? m.dqRules : m.dqRules.filter((r) => r.dimension === dim);
  const tolIssues = toleranceFindings(m);
  const noRule = cdesWithoutRule(m);
  const cdeName = (id: string) => m.cdes.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center gap-2 pb-2">
          <CardTitle className="mr-auto text-sm">Rule library ({m.dqRules.length}) — inventory of validation rules</CardTitle>
          <Select value={dim} onValueChange={(v) => setDim(v as typeof dim)}>
            <SelectTrigger className="h-8 w-40 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All dimensions</SelectItem>{DQ_DIMENSIONS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="sm" onClick={() => edit((x) => { x.dqRules.push({ id: `rule-${Date.now()}`, name: "New rule", dimension: "Completeness", check: "Describe what the rule checks.", threshold: 99, passRate: 100, links: [], remediation: "Describe the remediation." }); })}><Plus className="h-4 w-4" />Add rule</Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {m.dqRules.length === 0 ? (
            <EmptyState title="No quality rules yet" body="A rule is a check on data, such as 'every customer has a country'. Link it to critical data elements with the pass rate you can accept."
              action={<Button onClick={() => edit((x) => { x.dqRules.push({ id: `rule-${Date.now()}`, name: "New rule", dimension: "Completeness", check: "Describe what the rule checks.", threshold: 99, passRate: 100, links: [], remediation: "Describe the remediation." }); })}><Plus className="h-4 w-4" />Add a rule</Button>} />
          ) : (
          <Table className="min-w-[900px]">
            <TableHeader><TableRow><TableHead /><TableHead className="min-w-56">Rule</TableHead><TableHead>Dimension</TableHead><TableHead>Threshold</TableHead><TableHead>Pass</TableHead><TableHead className="min-w-64">Linked CDEs · tolerance %</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rules.map((r) => {
                const failing = r.links.some((l) => r.passRate < l.tolerance);
                return (
                  <TableRow key={r.id} className="align-top">
                    <TableCell className="pt-4"><RagDot rag={!r.links.length ? "amber" : failing ? "red" : "green"} /></TableCell>
                    <TableCell>
                      <CommitInput value={r.name} onCommit={(v) => upd(r.id, (t) => { t.name = v || t.name; })} />
                      <div className="mt-1 text-[11px] text-muted-foreground">{r.check}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1"><span className="font-mono text-[10px] text-muted-foreground">{r.id}</span></div>
                    </TableCell>
                    <TableCell>
                      <Select value={r.dimension} onValueChange={(v) => upd(r.id, (t) => { t.dimension = v as DQDimension; })}>
                        <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>{DQ_DIMENSIONS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell><CommitInput type="number" className="w-20" min={0} max={100} value={r.threshold} onCommit={(v) => upd(r.id, (t) => { t.threshold = Math.min(100, Math.max(0, Number(v) || 0)); })} /></TableCell>
                    <TableCell><CommitInput type="number" className={cn("w-20", failing && "border-destructive text-destructive")} min={0} max={100} value={r.passRate} onCommit={(v) => upd(r.id, (t) => { t.passRate = Math.min(100, Math.max(0, Number(v) || 0)); })} /></TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {r.links.map((l) => (
                          <div key={l.cdeId} className="flex items-center gap-1.5">
                            <span className={cn("min-w-0 flex-1 truncate text-xs", r.passRate < l.tolerance && "text-destructive")}>{cdeName(l.cdeId)}</span>
                            <CommitInput type="number" className={cn("w-20", l.tolerance < r.threshold && "border-warning")} min={0} max={100} value={l.tolerance} onCommit={(v) => upd(r.id, (t) => { const x = t.links.find((y) => y.cdeId === l.cdeId); if (x) x.tolerance = Math.min(100, Math.max(0, Number(v) || 0)); })} />
                            <OverflowMenu label="Unlink data" items={[{ label: "Unlink this data", onClick: () => upd(r.id, (t) => { t.links = t.links.filter((y) => y.cdeId !== l.cdeId); }), destructive: true }]} />
                          </div>
                        ))}
                        <Select value="" onValueChange={(v) => upd(r.id, (t) => { if (!t.links.some((y) => y.cdeId === v)) t.links.push({ cdeId: v, tolerance: t.threshold }); })}>
                          <SelectTrigger className="h-7 w-full text-xs text-muted-foreground"><SelectValue placeholder="+ Link CDE" /></SelectTrigger>
                          <SelectContent>{m.cdes.filter((c) => !r.links.some((l) => l.cdeId === c.id)).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </TableCell>
                    <TableCell><OverflowMenu label="Rule actions" items={[{ label: "Delete rule", onClick: () => edit((x) => { x.dqRules = x.dqRules.filter((y) => y.id !== r.id); }), destructive: true }]} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          )}
          <p className="mt-3 text-[11px] text-muted-foreground">Threshold is the library default (minimum pass %). Tolerance is the value agreed with the data owner for each CDE; a tolerance below the threshold is flagged. Each rule belongs to one of eight dimensions used in everyday practice (completeness, uniqueness, validity, accuracy, consistency, integrity, timeliness, reasonableness). ISO/IEC 25012 names 15 characteristics, including accuracy, completeness, consistency and currentness (timeliness). See Learn more on this page.</p>
        </CardContent>
      </Card>
      <div className="space-y-4 xl:self-start">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">CDE coverage</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-baseline justify-between"><span className="text-muted-foreground">CDEs with ≥ 1 rule</span><span className="font-mono text-lg font-semibold">{ruleCoveragePct(m)}%</span></div>
            {noRule.length > 0 && <div><div className="mb-1 font-medium">Without a rule ({noRule.length})</div><div className="flex flex-wrap gap-1">{noRule.map((c) => <Badge key={c.id} variant="outline" className="text-[10px] font-normal">{c.name}</Badge>)}</div></div>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Tolerance consistency</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            {tolIssues.length === 0 ? <p className="text-muted-foreground">All tolerances are consistent.</p> : tolIssues.map((f, i) => (
              <div key={i} className="rounded border border-warning/40 bg-warning/10 p-2">
                {f.kind === "loosened" ? <><span className="font-medium">{f.cde.name}</span>: “{f.rule.name}” at {f.tolerance}% vs library {f.rule.threshold}%</>
                  : <><span className="font-medium">{f.cde.name}</span>: {f.dimension} tolerances differ ({f.tolerances.join("% / ")}%)</>}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ---------- Data controls: ownership consistency, AI bias ---------- */


function OwnershipPanel() {
  const m = useModel();
  const fs = ownershipFindings(m);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Ownership matrix consistency</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1.5 text-xs">
        <p className="text-muted-foreground">Each CDE should have a business data owner and a data steward from its own domain, in different roles.</p>
        {fs.length === 0 ? <p className="text-success">Ownership matrix is consistent.</p> : fs.map((f) => (
          <div key={f.key} className="flex items-start gap-2 rounded border p-2">
            <SevBadge s={f.severity} />
            <div className="min-w-0 flex-1"><div className="font-medium">{f.title}</div><div className="text-muted-foreground">{f.cdeIds.map((id) => m.cdes.find((c) => c.id === id)?.name ?? id).join(", ")}</div></div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronRight, Pencil, Plus } from "lucide-react";
import { CommitInput, MissionSelect, OverflowMenu, PageHeader, RagDot, RoleSelect, SevBadge } from "@/components/gov/ui";
import { tabSearch } from "@/lib/gov-utils";
import { Sparkline } from "@/components/gov/charts";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePhoneWidth } from "@/lib/paging";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { ViewToggle } from "@/components/gov/ViewToggle";
import { useViewMode } from "@/lib/view-mode";
import { useGov, useModel } from "@/store/model";
import { EmptyState } from "@/components/gov/help";
import { StarterRolesOffer } from "@/components/gov/StarterRolesOffer";
import { DqRulesTab } from "@/components/gov/DqRules";
import { urlQuery } from "@/lib/url-query";
import { useFilteredList } from "@/lib/filtered-list";
import { ListMore, ListSearch } from "@/components/gov/ListControls";
import { matchesQuery } from "@/domain/engine/search";
import { NewKpiDialog, NewWorkflowDialog } from "@/components/gov/Creators";
import { totalSla, workflowWarnings } from "@/domain/engine/workflow";
import { kpiCurrent, kpiRag, kpiTrend } from "@/domain/engine/metrics";
import { derivedMissionForControl, derivedMissionForKpi, missionForControl, missionForKpi } from "@/domain/engine/links";
import { defaultRoleIds, getRole, isVacant, needsPerson, COMPLIANCE_WINDOW_HOURS } from "@/domain/engine/helpers";
import type { Control, Kpi, ModelState, Workflow, WorkflowStep } from "@/domain/types";
import { CONTROL_FREQUENCIES, CONTROL_RESULTS, type ControlResult } from "@/domain/types";
import { controlStatus, controlTestingSummary } from "@/domain/engine/control-testing";
import { ownershipFindings } from "@/domain/engine/dq";
import { newId } from "@/domain/engine/ids";
import { Field, ReadFirstCard, RecordSheet } from "@/components/gov/ReadFirst";

export const Route = createFileRoute("/configure")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; q?: string } => ({ ...tabSearch(s), ...urlQuery(s) }),
  head: () => ({ meta: [
    { title: "Controls & KPIs · Governance OS" },
    { name: "description", content: "Configure governance workflows, controls and KPIs for your organisation." },
    { property: "og:title", content: "Controls & KPIs · Governance OS" },
    { property: "og:description", content: "Configure governance workflows, controls and KPIs for your organisation." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Configure,
});

const TABS = ["workflows", "rules", "controls", "kpis"] as const;

function Configure() {
  const { tab, q } = Route.useSearch();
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
          <TabsTrigger value="kpis">Measures (KPIs)</TabsTrigger>
        </TabsList>
        <TabsContent value="workflows"><WorkflowsTab q={q} /></TabsContent>
        <TabsContent value="rules"><DqRulesTab q={q} /></TabsContent>
        <TabsContent value="controls"><ControlsTab q={q} /></TabsContent>
        <TabsContent value="kpis"><KpisTab q={q} /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------- Workflows ---------- */

function WorkflowsTab({ q }: { q?: string | undefined }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const fromQuery = () => (q ? m.workflows.find((w) => matchesQuery(q, w.name))?.id : undefined);
  const [sel, setSel] = useState(fromQuery() ?? m.workflows[0]?.id ?? "");
  // Arriving from Quick search with a workflow's name: select that workflow.
  useEffect(() => { const id = fromQuery(); if (id) setSel(id); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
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
    updWf((w) => { w.steps.push({ id: newId("s"), name: "New step", roleId: d.owner, slaHours: 24, ...(d.escalation && d.escalation !== d.owner ? { escalationRoleId: d.escalation, escalateAfterHours: 36 } : {}) }); });
  };

  const all = m.workflows.map((w) => ({ w, ws: workflowWarnings(m, w), tot: totalSla(w), p: m.processes.find((x) => x.id === w.processId) }));
  const blocked = all.filter((a) => a.ws.some((x) => x.severity === "critical")).length;
  const vacantSteps = m.workflows.reduce((n, w) => n + w.steps.filter((st) => isVacant(getRole(m, st.roleId))).length, 0);
  const stepCount = m.workflows.reduce((n, w) => n + w.steps.length, 0);
  const noEscalation = m.workflows.reduce((n, w) => n + w.steps.filter((st) => !st.escalationRoleId).length, 0);
  const overWindow = all.filter((a) => a.p?.regulatory && a.tot > COMPLIANCE_WINDOW_HOURS).length;
  const summary: [string, string, boolean][] = [
    ["Workflows", `${m.workflows.length} · ${stepCount} steps`, false],
    ["With a critical issue", `${blocked}`, blocked > 0],
    ["Steps with a vacant owner", `${vacantSteps}`, vacantSteps > 0],
    ["Steps with no escalation", `${noEscalation}`, noEscalation > 0],
    ["Over the compliance window", `${overWindow}`, overWindow > 0],
  ];
  return (
    <div className="space-y-4">
    <dl data-testid="workflow-summary" className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-card px-4 py-3 sm:grid-cols-3 lg:grid-cols-5">
      {summary.map(([k, v, bad], i) => (
        <div key={k} className={cn("min-w-0", i === 0 && "col-span-2 sm:col-span-1")}>
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className={cn("font-mono text-base font-semibold", bad && "text-destructive")}>{v}</dd>
        </div>
      ))}
    </dl>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <div className="self-start rounded-lg border bg-card">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Workflows</h2>
        </div>
        <div className="p-1.5">
          {all.map(({ w, ws, tot, p }) => {
            const worst = ws.some((x) => x.severity === "critical") ? "red" : ws.some((x) => x.severity === "high" || x.severity === "medium") ? "amber" : "green";
            const issues = ws.filter((x) => x.severity !== "low").length;
            return (
              <button key={w.id} type="button" data-testid="workflow-item" onClick={() => setSel(w.id)} aria-current={w.id === wf.id ? "true" : undefined} className={cn("flex w-full items-start gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted", w.id === wf.id && "bg-muted")}>
                <span className="mt-1.5"><RagDot rag={worst} /></span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate", w.id === wf.id && "font-medium")}>{w.name}</span>
                  <span className="block text-xs text-muted-foreground">{w.steps.length} step{w.steps.length === 1 ? "" : "s"} · <span className={cn("font-mono", p?.regulatory && tot > COMPLIANCE_WINDOW_HOURS && "text-destructive")}>{tot}h</span> · {issues ? `${issues} issue${issues === 1 ? "" : "s"}` : "no issues"}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p data-testid="workflow-legend" className="flex flex-wrap gap-x-3 gap-y-1 border-t px-3 py-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><RagDot rag="red" />Critical issue</span>
          <span className="inline-flex items-center gap-1"><RagDot rag="amber" />To review</span>
          <span className="inline-flex items-center gap-1"><RagDot rag="green" />Clear</span>
        </p>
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
          <div className="p-4">
            <div className="flex flex-wrap items-stretch gap-x-1 gap-y-3">
              {wf.steps.map((s, i) => {
                const role = getRole(m, s.roleId);
                const vacant = isVacant(role);
                const unnamed = needsPerson(role) && role?.template;
                return (
                  <div key={s.id} data-testid="workflow-step" className="flex w-full items-center gap-1 sm:w-auto">
                    <div className={cn("group relative w-full space-y-2 sm:w-60 rounded-lg border bg-background p-3")}>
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
                      {vacant && <Badge variant="danger">Vacant owner</Badge>}
                      {unnamed && !vacant && <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Assign a person</span>}
                      <div><Label className="text-xs text-muted-foreground">Owner</Label><RoleSelect m={m} value={s.roleId} label={`Owner for ${s.name}`} onChange={(v) => v && updStep(s.id, (t) => { t.roleId = v; })} /></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><Label className="text-xs text-muted-foreground">SLA (h)</Label><CommitInput type="number" min={1} value={s.slaHours} onCommit={(v) => updStep(s.id, (t) => { t.slaHours = Math.max(1, Number(v) || 1); })} /></div>
                        <div><Label className="text-xs text-muted-foreground">Escalate after (h)</Label><CommitInput type="number" min={1} value={s.escalateAfterHours ?? ""} placeholder="—" onCommit={(v) => updStep(s.id, (t) => { if (v) t.escalateAfterHours = Math.max(1, Number(v) || 1); else delete t.escalateAfterHours; })} /></div>
                      </div>
                      <div><Label className="text-xs text-muted-foreground">Escalation to</Label><RoleSelect m={m} value={s.escalationRoleId} allowNone label={`Escalation for ${s.name}`} onChange={(v) => updStep(s.id, (t) => { if (v) { t.escalationRoleId = v; t.escalateAfterHours ??= t.slaHours; } else { delete t.escalationRoleId; delete t.escalateAfterHours; } })} /></div>
                    </div>
                    {i < wf.steps.length - 1 && <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" />}
                  </div>
                );
              })}
              <button type="button" disabled={!m.roles.length} title={m.roles.length ? undefined : "Add a role on the Operating model page first"} onClick={addStep} className="flex min-h-12 w-full shrink-0 sm:min-h-24 sm:w-36 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-muted/50 disabled:opacity-50">
                <Plus className="mr-1 h-3.5 w-3.5" />Add step
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}

/* ---------- Controls ---------- */

/** How the control framework is doing: what the last tests found, and which controls are overdue or never tested. */
function ControlTestingStrip({ m }: { m: ModelState }) {
  const t = controlTestingSummary(m);
  const items: [string, number, boolean][] = [
    ["Effective", t.effective, false],
    ["Partly effective", t.partly, t.partly > 0],
    ["Not effective", t.failing, t.failing > 0],
    ["Test overdue", t.overdue, t.overdue > 0],
    ["Not tested yet", t.untested, t.untested > 0],
  ];
  return (
    <dl data-testid="control-testing" className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-muted/30 px-4 py-3 sm:grid-cols-5">
      {items.map(([k, v, bad], i) => (
        <div key={k} className={cn("min-w-0", i === 0 && "col-span-2 sm:col-span-1")}>
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className={cn("font-mono text-base font-semibold", bad && "text-destructive", i === 0 && v > 0 && "text-success")}>{v}<span className="ml-1 text-xs font-normal text-muted-foreground">of {m.controls.length}</span></dd>
        </div>
      ))}
    </dl>
  );
}

function newControl(x: ModelState) {
  const proc = x.processes[0]?.id ?? "";
  x.controls.push({ id: newId("c"), name: "New control", type: "detective", frequency: "Monthly", ownerRoleId: defaultRoleIds(x).owner, linkedProcessId: proc, ...(proc ? {} : { missionId: "decide" }) });
}

function ControlsTab({ q }: { q?: string | undefined }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const f = useFilteredList(m.controls, (c) => [c.name, c.type], q, 50);
  const upd = (id: string, fn: (c: Control) => void) => edit((x) => { const t = x.controls.find((c) => c.id === id); if (t) fn(t); });
  const unlinked = m.controls.filter((c) => !missionForControl(c));
  return (
    <div className="space-y-4">
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between pb-2">
        <CardTitle>Control framework ({m.controls.length})</CardTitle>
        <Button size="sm" disabled={!m.roles.length} title={m.roles.length ? undefined : "Add a role on the Operating model page first"} onClick={() => edit((x) => { newControl(x); })}><Plus className="h-4 w-4" />Add control</Button>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {m.controls.length === 0 ? (
          <EmptyState title="No controls yet" body="A control is a routine check that stops or catches a problem, such as a monthly review that every critical data element still has an owner."
            action={<Button disabled={!m.roles.length} title={m.roles.length ? undefined : "Add a role on the Operating model page first"} onClick={() => edit((x) => { newControl(x); })}><Plus className="h-4 w-4" />Add a control</Button>} />
        ) : (
        <>
        <ControlTestingStrip m={m} />
        <ListSearch f={f} noun="controls" />
        <div className="mt-2 space-y-1.5">
          {f.paged.shown.map((c) => {
            const st = controlStatus(c);
            const owner = getRole(m, c.ownerRoleId);
            const vacant = isVacant(owner);
            const proc = m.processes.find((p) => p.id === c.linkedProcessId);
            const mission = missionForControl(c);
            return (
              <ReadFirstCard key={c.id} dense testId="control-row" title={c.name}
                badge={<Badge variant="outline" className="text-xs font-normal capitalize">{c.type}</Badge>}
                menu={<OverflowMenu label={`Actions for ${c.name}`} items={[{ label: "Delete control", onClick: () => edit((x) => { x.controls = x.controls.filter((y) => y.id !== c.id); }), destructive: true }]} />}
                facts={[["Every", c.frequency], ["Owner", owner?.name ?? "None", !owner || vacant], ["Last test", st.label, st.bad], ["Process", proc?.name ?? "None", !proc], ["Mission", mission?.short ?? "None", !mission]]}
                gaps={[vacant && "a person in the owner role", !proc && "process", !mission && "mission", st.state === "untested" && "a first test", st.state === "overdue" && "a test (overdue)", st.state === "failing" && "a fix and a retest"]}
                description="Control. Each field saves when you leave it.">
                <Field label="Name" className="sm:col-span-2"><CommitInput label={`Name of control ${c.id}`} value={c.name} onCommit={(v) => upd(c.id, (t) => { t.name = v || t.name; })} /></Field>
                <Field label="Type">
                  <Select value={c.type} onValueChange={(v) => upd(c.id, (t) => { t.type = v as Control["type"]; })}>
                    <SelectTrigger className="h-8 text-xs" aria-label={`Type of ${c.name}`}><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="preventive">Preventive</SelectItem><SelectItem value="detective">Detective</SelectItem><SelectItem value="corrective">Corrective</SelectItem></SelectContent>
                  </Select>
                </Field>
                <Field label="Frequency">
                  <Select value={c.frequency} onValueChange={(v) => upd(c.id, (t) => { t.frequency = v; })}>
                    <SelectTrigger className="h-8 text-xs" aria-label={`Frequency of ${c.name}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{(CONTROL_FREQUENCIES.includes(c.frequency as never) ? CONTROL_FREQUENCIES : [c.frequency, ...CONTROL_FREQUENCIES]).map((fr) => <SelectItem key={fr} value={fr}>{fr}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <Field label="Last tested"><CommitInput type="date" label={`Last test of ${c.name}`} value={c.lastTested ?? ""} onCommit={(v) => upd(c.id, (t) => { if (v) t.lastTested = v; else { delete t.lastTested; delete t.testResult; } })} /></Field>
                <Field label="Test result">
                  <Select value={c.testResult ?? "none"} onValueChange={(v) => upd(c.id, (t) => { if (v === "none") delete t.testResult; else t.testResult = v as ControlResult; })}>
                    <SelectTrigger className="h-8 text-xs" aria-label={`Test result of ${c.name}`}><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="none">Not recorded</SelectItem>{CONTROL_RESULTS.map((r) => <SelectItem key={r} value={r} className="capitalize">{r[0]!.toUpperCase() + r.slice(1)}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <Field label="Owner"><RoleSelect m={m} value={c.ownerRoleId} label={`Owner of ${c.name}`} className={vacant ? "border-destructive" : undefined} onChange={(v) => v && upd(c.id, (t) => { t.ownerRoleId = v; })} /></Field>
                <Field label="Process it protects">
                  <Select value={c.linkedProcessId} onValueChange={(v) => upd(c.id, (t) => { t.linkedProcessId = v; })}>
                    <SelectTrigger className="h-8 text-xs" aria-label={`Process for ${c.name}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{m.processes.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <Field label="Mission" className="sm:col-span-2"><MissionSelect label={`Mission for ${c.name}`} value={c.missionId} autoLabel={derivedMissionForControl(c)?.short} className={!mission ? "border-warning" : undefined} onChange={(v) => upd(c.id, (t) => { if (v) t.missionId = v; else delete t.missionId; })} /></Field>
              </ReadFirstCard>
            );
          })}
        </div>
        <ListMore f={f} noun="controls" />
        </>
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

function KpisTab({ q }: { q?: string | undefined }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [adding, setAdding] = useState(false);
  // Off-target measures lead, then the ones close to target, then those on target (stable order within each).
  const RAG_ORDER = { red: 0, amber: 1, green: 2 } as const;
  const ordered = [...m.kpis].sort((a, b) => RAG_ORDER[kpiRag(m, a) as keyof typeof RAG_ORDER] - RAG_ORDER[kpiRag(m, b) as keyof typeof RAG_ORDER]);
  const f = useFilteredList(ordered, (k) => [k.name], q, 50);
  const unlinked = m.kpis.filter((k) => !missionForKpi(k));
  const move = (k: (typeof m.kpis)[number]) => {
    const t = kpiTrend(m, k);
    if (t.length < 2) return 0;
    const d = t[t.length - 1]! - t[t.length - 2]!;
    return d === 0 ? 0 : (d > 0) === (k.direction === "higher") ? 1 : -1;
  };
  const rag: { green: number; amber: number; red: number } = { green: 0, amber: 0, red: 0 };
  for (const k of m.kpis) { const r = kpiRag(m, k); if (r === "green" || r === "amber" || r === "red") rag[r] += 1; }
  const [view, setView] = useViewMode("kpis");
  const [editKpi, setEditKpi] = useState<string | null>(null);
  const kpiDescription = (k: Kpi) => (k.metric ? "Measure computed from the model. Each field saves when you leave it." : "Measure. Each field saves when you leave it.");
  /** The measure editor: the same fields in the card view and the table view. */
  const kpiFields = (k: Kpi) => {
    const mission = missionForKpi(k);
    return (
      <>
                <Field label="Name" className="sm:col-span-2"><CommitInput label={`Name of measure ${k.id}`} className="font-medium" value={k.name} onCommit={(v) => edit((x) => { const t = x.kpis.find((y) => y.id === k.id); if (t && v.trim()) t.name = v.trim(); })} /></Field>
                <Field label="Current">
                  {k.metric ? <div className="font-mono text-sm">{kpiCurrent(m, k)} <span className="text-xs text-muted-foreground">{k.unit}</span> <Badge variant="secondary" className="ml-1 text-xs">live</Badge></div>
                    : <CommitInput type="number" label={`Current value of ${k.name}`} className="w-24" value={k.current} onCommit={(v) => edit((x) => { x.kpis.find((y) => y.id === k.id)!.current = Number(v) || 0; })} />}
                </Field>
                <Field label="Target"><div className="flex items-center gap-1"><span className="text-xs text-muted-foreground">{k.direction === "higher" ? "≥" : "≤"}</span><CommitInput type="number" label={`Target of ${k.name}`} className="w-20" value={k.target} onCommit={(v) => edit((x) => { x.kpis.find((y) => y.id === k.id)!.target = Number(v) || 0; })} /><span className="text-xs text-muted-foreground">{k.unit}</span></div></Field>
                <Field label="Owner" className="sm:col-span-2"><RoleSelect m={m} value={k.ownerRoleId ?? null} allowNone label={`Owner of ${k.name}`} onChange={(v) => edit((x) => { const t = x.kpis.find((y) => y.id === k.id); if (t) t.ownerRoleId = v ?? null; })} /></Field>
                <Field label="Mission" className="sm:col-span-2"><MissionSelect label={`Mission for ${k.name}`} value={k.missionId} autoLabel={derivedMissionForKpi(k)?.short} className={!mission ? "border-warning" : undefined} onChange={(v) => edit((x) => { const t = x.kpis.find((y) => y.id === k.id); if (!t) return; if (v) t.missionId = v; else delete t.missionId; })} /></Field>
                <Field label="How it is calculated" className="sm:col-span-2"><p className="text-xs">{k.formula}</p></Field>
      </>
    );
  };
  const kpiMenu = (k: Kpi) => <OverflowMenu label={`Actions for ${k.name}`} items={[{ label: "Delete measure", onClick: () => edit((x) => { x.kpis = x.kpis.filter((y) => y.id !== k.id); }), destructive: true }]} />;
  const phone = usePhoneWidth();
  const roleName = (id: string | null | undefined) => (id ? m.roles.find((r) => r.id === id)?.name ?? id : "None");
  const better = m.kpis.filter((k) => move(k) > 0).length;
  const worse = m.kpis.filter((k) => move(k) < 0).length;
  if (m.kpis.length === 0) return (
    <>
      <EmptyState title="No measures yet" body="A measure is a number you track to see whether governance is working, for example the share of critical data with a named owner."
        action={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add a measure</Button>} />
      <NewKpiDialog open={adding} onClose={() => setAdding(false)} />
    </>
  );
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2"><CardTitle>KPIs — values marked "live" are computed from the model</CardTitle><Button size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add a measure</Button></CardHeader>
      <CardContent className="overflow-x-auto">
        <dl data-testid="kpi-summary" className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-muted/30 px-4 py-3 sm:grid-cols-5">
          {([["On target", rag.green ?? 0, "text-success"], ["Close to target", rag.amber ?? 0, "text-warning-foreground"], ["Off target", rag.red ?? 0, "text-destructive"], ["Improving since last value", better, ""], ["Getting worse", worse, worse ? "text-destructive" : ""]] as [string, number, string][]).map(([label, v, tone], i) => (
            <div key={label} className={cn("min-w-0", i === 4 && "col-span-2 sm:col-span-1")}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className={cn("font-mono text-base font-semibold", tone)}>{v}<span className="ml-1 text-xs font-normal text-muted-foreground">of {m.kpis.length}</span></dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-2"><ListSearch f={f} noun="measures" /><ViewToggle mode={view} onChange={setView} testId="kpi-view" /></div>
        {view === "table" && !phone ? (
          <Table className="inline-edit-table mt-2 text-sm" data-testid="kpi-table">
            <TableHeader><TableRow><TableHead className="w-6"><span className="sr-only">Status</span></TableHead><TableHead>Measure and formula</TableHead><TableHead className="text-right">Current</TableHead><TableHead>Target</TableHead><TableHead className="text-right">Previous</TableHead><TableHead className="text-right">Change</TableHead><TableHead>Owner</TableHead><TableHead>Mission</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
            <TableBody>{f.paged.shown.map((k) => {
              const tr = kpiTrend(m, k);
              const prev = tr.length >= 2 ? tr[tr.length - 2] : undefined;
              const cur = k.metric ? kpiCurrent(m, k) : k.current;
              const delta = prev === undefined ? null : Math.round((cur - prev) * 10) / 10;
              const mission = missionForKpi(k);
              return (
                <TableRow key={k.id} data-testid="kpi-table-row">
                  <TableCell><RagDot rag={kpiRag(m, k)} /></TableCell>
                  <TableCell className="min-w-56"><div className="font-medium">{k.name}</div><div className="text-xs text-muted-foreground">{k.formula}</div></TableCell>
                  <TableCell className="whitespace-nowrap text-right font-mono">{k.metric ? <>{cur} <span className="text-xs text-muted-foreground">{k.unit}</span> <Badge variant="secondary" className="ml-1 text-xs">live</Badge></> : <CommitInput type="number" label={`Current value of ${k.name}`} className="ml-auto w-20 text-right" value={k.current} onCommit={(v) => edit((x) => { x.kpis.find((y) => y.id === k.id)!.current = Number(v) || 0; })} />}</TableCell>
                  <TableCell className="whitespace-nowrap"><div className="flex items-center gap-1"><span className="text-xs text-muted-foreground">{k.direction === "higher" ? "≥" : "≤"}</span><CommitInput type="number" label={`Target of ${k.name}`} className="w-20" value={k.target} onCommit={(v) => edit((x) => { x.kpis.find((y) => y.id === k.id)!.target = Number(v) || 0; })} /><span className="text-xs text-muted-foreground">{k.unit}</span></div></TableCell>
                  <TableCell className="text-right font-mono text-xs">{prev ?? "—"}</TableCell>
                  <TableCell className={cn("text-right font-mono text-xs", move(k) > 0 && "text-success", move(k) < 0 && "text-destructive")}>{delta === null ? "—" : `${delta > 0 ? "+" : ""}${delta}`}</TableCell>
                  <TableCell className="min-w-40"><RoleSelect m={m} value={k.ownerRoleId ?? null} allowNone label={`Owner of ${k.name}`} onChange={(v) => edit((x) => { const t = x.kpis.find((y) => y.id === k.id); if (t) t.ownerRoleId = v ?? null; })} /></TableCell>
                  <TableCell className={cn("text-xs", !mission && "text-warning-foreground")}>{mission?.short ?? "None"}</TableCell>
                  <TableCell><div className="flex items-center gap-1">
                    <Button size="sm" variant="outline" aria-label={`Edit ${k.name}`} onClick={() => setEditKpi(k.id)}><Pencil className="h-3.5 w-3.5" />Edit</Button>
                    {kpiMenu(k)}
                  </div></TableCell>
                </TableRow>
              );
            })}</TableBody>
          </Table>
        ) : (
        <div className="mt-2 space-y-1.5">
          {f.paged.shown.map((k) => {
            const mission = missionForKpi(k);
            const tr = kpiTrend(m, k);
            const prev = tr.length >= 2 ? tr[tr.length - 2] : undefined;
            const cur = k.metric ? kpiCurrent(m, k) : k.current;
            return (
              <ReadFirstCard key={k.id} dense testId="kpi-row" title={k.name}
                lead={<RagDot rag={kpiRag(m, k)} />}
                badge={<span className="font-mono text-xs">{cur} {k.unit} <span className="text-muted-foreground">/ {k.direction === "higher" ? "≥" : "≤"} {k.target}</span>{k.metric && <Badge variant="secondary" className="ml-1 text-xs">live</Badge>}</span>}
                sub={<div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="min-w-0 text-xs text-muted-foreground">{k.formula}</span><Sparkline values={tr} />{prev !== undefined && <span data-testid="kpi-move" className={cn("text-xs", move(k) < 0 ? "text-destructive" : "text-muted-foreground")}>{move(k) > 0 ? "Better" : move(k) < 0 ? "Worse" : "No change"} than before ({prev})</span>}</div>}
                menu={kpiMenu(k)}
                facts={[["Owner", roleName(k.ownerRoleId), !k.ownerRoleId], ["Mission", mission?.short ?? "None", !mission]]}
                gaps={[!mission && "mission", !k.ownerRoleId && "owner"]}
                description={kpiDescription(k)}>
                {kpiFields(k)}
              </ReadFirstCard>
            );
          })}
        </div>
        )}
        <ListMore f={f} noun="measures" />
        {(() => {
          const k = editKpi ? m.kpis.find((x) => x.id === editKpi) : undefined;
          return k ? <RecordSheet open onOpenChange={(v) => { if (!v) setEditKpi(null); }} title={k.name} description={kpiDescription(k)}>{kpiFields(k)}</RecordSheet> : null;
        })()}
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

/* ---------- DQ rules: see components/gov/DqRules.tsx ---------- */

/* ---------- Data controls: ownership consistency, AI bias ---------- */


function OwnershipPanel() {
  const m = useModel();
  const fs = ownershipFindings(m);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Ownership matrix consistency</CardTitle>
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

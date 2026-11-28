import { createFileRoute, Link } from "@tanstack/react-router";
import { controlsForMission, kpisForMission } from "@/domain/engine/links";
import { kpiCurrent } from "@/domain/engine/metrics";
import { useMemo, useState, type ReactNode } from "react";
import { Calculator, FileDown, PencilLine, Printer } from "lucide-react";
import { PageHeader, Stat } from "@/components/gov/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { missionCoverage } from "@/domain/engine/knowledge";
import { activityPct, metricCurrent, metricRag } from "@/domain/engine/practice";
import { getRole } from "@/domain/engine/helpers";
import { areasForMission, type Mission } from "@/domain/missions";
import { ACTIVITY_STATUSES, methodsForMission, measuresForMission, practicesForMission, type ActivityStatus } from "@/domain/practice";
import type { ArtefactStatus } from "@/domain/types";

export const Route = createFileRoute("/missions")({
  head: () => ({ meta: [
    { title: "Missions · Governance OS" },
    { name: "description", content: "Six outcome missions for the Halvard Group operating model." },
    { property: "og:title", content: "Missions · Governance OS" },
    { property: "og:description", content: "Six outcome missions for the Halvard Group operating model." },
  ] }),
  component: MissionsPage,
});

const STATUS_TONE: Record<"Strong" | "Developing" | "Weak", string> = {
  Strong: "border-success/40 bg-success/10 text-success",
  Developing: "border-warning/40 bg-warning/20 text-warning-foreground",
  Weak: "border-destructive/30 bg-destructive/10 text-destructive",
};
const ART_TONE: Record<ArtefactStatus, string> = { Approved: "text-success", Draft: "text-warning-foreground", Missing: "text-destructive" };
const ART_DOT: Record<ArtefactStatus, string> = { Approved: "bg-success", Draft: "bg-warning", Missing: "bg-destructive" };
const ACT_TONE: Record<ActivityStatus, { dot: string; text: string; row: string }> = {
  done: { dot: "bg-success", text: "text-success", row: "bg-success/5" },
  in_progress: { dot: "bg-warning", text: "text-warning-foreground", row: "" },
  not_started: { dot: "bg-muted-foreground/40", text: "text-muted-foreground", row: "" },
};
const covTone = (c: number) => (c >= 70 ? "text-success" : c >= 50 ? "text-warning-foreground" : "text-destructive");

function Section({ title, desc, aside, children }: { title: string; desc?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3 border-b pb-2">
        <div><h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>{desc && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}</div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function StatusRow({ dot, title, purpose, tone, label, control }: { dot: string; title: string; purpose: string; tone?: string; label: string; control: ReactNode }) {
  return (
    <li className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-lg border p-3", tone)}>
      <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", dot)} aria-hidden />
      <div className="min-w-0"><div className="text-sm font-medium">{title}</div><p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{purpose}</p></div>
      <div className="shrink-0"><div className="print:hidden">{control}</div><span className="hidden text-xs font-medium print:inline">{label}</span></div>
    </li>
  );
}

function MissionsPage() {
  const m = useModel();
  const scores = useMemo(() => missionCoverage(m), [m]);
  const [open, setOpen] = useState<string | null>(null);
  const sel = scores.find((s) => s.mission.id === open);
  const avg = Math.round(scores.reduce((a, b) => a + b.coverage, 0) / scores.length);
  const arts = scores.flatMap((s) => areasForMission(s.mission.id).flatMap((a) => a.artefacts));
  const approved = arts.filter((a) => m.artefacts[a.id] === "Approved").length;
  return (
    <div className="space-y-4">
      <PageHeader title="Missions" desc="Six jobs the operating model has to get done. Coverage combines assessed practice (50%) with approved outputs (30%) and practice progress (20%). Open a mission to work the checklist, outputs, methods and measures."
        actions={<><Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</Button><Button asChild variant="outline"><Link to="/roadmap">Roadmap & policies</Link></Button></>} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Average coverage" value={`${avg}%`} tone={avg >= 70 ? "good" : avg >= 50 ? "warn" : "bad"} sub="across all missions" />
        <Stat label="Strong missions" value={scores.filter((s) => s.status === "Strong").length} sub="coverage ≥ 70%" tone="good" />
        <Stat label="Weak missions" value={scores.filter((s) => s.status === "Weak").length} sub="coverage < 50%" tone="bad" />
        <Stat label="Outputs approved" value={`${approved} / ${arts.length}`} sub={`${arts.filter((a) => (m.artefacts[a.id] ?? "Missing") === "Missing").length} missing`} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {scores.map((s) => (
          <button key={s.mission.id} type="button" onClick={() => setOpen(s.mission.id)} className="print-keep-button break-inside-avoid text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg" aria-label={`Open ${s.mission.name}`}>
            <Card className="h-full transition-colors hover:border-primary/50 hover:bg-primary/5">
              <CardContent className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-semibold">{s.mission.name}</div>
                  <Badge variant="outline" className={cn("text-[10px]", STATUS_TONE[s.status])}>{s.status}</Badge>
                </div>
                <p className="line-clamp-3 flex-1 text-xs leading-relaxed text-muted-foreground">{s.mission.promise}</p>
                <div className="flex items-center gap-2"><Progress value={s.coverage} className="h-2" aria-label="Coverage" /><span className={cn("w-10 text-right font-mono text-sm font-semibold", covTone(s.coverage))}>{s.coverage}%</span></div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                  <span>Practice <span className="font-mono text-foreground">{s.maturity}</span> / {s.target}</span>
                  <span>Outputs <span className="font-mono text-foreground">{s.artefactPct}%</span></span>
                  <span>Progress <span className="font-mono text-foreground">{s.activityPct}%</span></span>
                </div>
              </CardContent>
            </Card>
          </button>
        ))}
      </div>
      {sel && <MissionDetail mission={sel.mission} coverage={sel.coverage} maturity={sel.maturity} target={sel.target} onClose={() => setOpen(null)} />}
    </div>
  );
}

function MissionDetail({ mission, coverage, maturity, target, onClose }: { mission: Mission; coverage: number; maturity: number; target: number; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const areas = areasForMission(mission.id);
  const artefacts = areas.flatMap((a) => a.artefacts);
  const capabilities = [...new Set(areas.flatMap((a) => a.capabilities))];
  const roles = [...new Set(areas.flatMap((a) => a.roles))];
  const raciActs = areas.flatMap((a) => a.activities);
  const practices = practicesForMission(mission.id);
  const methods = methodsForMission(mission.id);
  const measures = measuresForMission(mission.id);
  const policies = areas.map((a) => a.policy);
  const roleIds = [...new Set(raciActs.flatMap((a) => [a.A, ...a.R, ...a.C, ...a.I]))];
  const cell = (act: (typeof raciActs)[number], rid: string) => (act.A === rid ? "A" : act.R.includes(rid) ? "R" : act.C.includes(rid) ? "C" : act.I.includes(rid) ? "I" : "");

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-background/60 print:static print:bg-transparent" onClick={onClose}>
      <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l bg-background p-5 shadow-xl print:h-auto print:max-w-none print:border-0 print:shadow-none" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={mission.name}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{mission.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{mission.promise}</p>
            <p className="mt-1 text-xs text-muted-foreground">{mission.includes}</p>
          </div>
          <Button variant="ghost" size="sm" className="print:hidden" onClick={onClose}>Close</Button>
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline">Coverage {coverage}%</Badge>
          <Badge variant="outline">Practice {maturity} / target {target}</Badge>
          <Button asChild size="sm" variant="outline"><Link to={mission.href}>Open workspace</Link></Button>
        </div>
        <Tabs defaultValue="practices" className="mt-2">
          <TabsList className="mb-3 h-auto flex-wrap justify-start">
            <TabsTrigger value="practices">Practices</TabsTrigger>
            <TabsTrigger value="outputs">Outputs</TabsTrigger>
            <TabsTrigger value="methods">Methods</TabsTrigger>
            <TabsTrigger value="measures">Measures</TabsTrigger>
            <TabsTrigger value="raci">Accountabilities</TabsTrigger>
            <TabsTrigger value="policy">Policy</TabsTrigger>
          </TabsList>
          <TabsContent value="practices">
            {(() => { const list = practices; const st = (id: string): ActivityStatus => (m.activityStatus ?? {})[id] ?? "not_started"; const done = list.filter((x) => st(x.id) === "done").length; const pct = activityPct(m, mission.id); return (
              <Section title="Practice checklist" desc="Mark progress as work is done; it feeds coverage and the roadmap."
                aside={<div className="flex items-center gap-2 text-xs"><span className="text-muted-foreground">{done} of {list.length} done</span><Progress value={pct} className="h-1.5 w-20" aria-label="Practice progress" /><span className={cn("font-mono font-semibold", covTone(pct))}>{pct}%</span></div>}>
                {capabilities.length > 0 && <ul className="mb-3 grid gap-2 sm:grid-cols-2">{capabilities.slice(0, 8).map((c) => <li key={c} className="rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed">{c}</li>)}</ul>}
                <ul className="space-y-2">{list.map((act) => { const v = st(act.id); const tone = ACT_TONE[v]; return (
                  <StatusRow key={act.id} dot={tone.dot} tone={tone.row} title={act.name} purpose={act.purpose} label={ACTIVITY_STATUSES.find((x) => x.id === v)?.label ?? v}
                    control={<Select value={v} onValueChange={(nv) => edit((x) => { x.activityStatus[act.id] = nv as ActivityStatus; })}>
                      <SelectTrigger className={cn("h-8 w-32 text-xs font-medium", tone.text)} aria-label={`Status of ${act.name}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{ACTIVITY_STATUSES.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>} />); })}</ul>
              </Section>); })()}
          </TabsContent>
          <TabsContent value="outputs">
            {(() => { const st = (id: string): ArtefactStatus => m.artefacts[id] ?? "Missing"; const ok = artefacts.filter((x) => st(x.id) === "Approved").length; return (
              <Section title="Outputs" desc="Documents and other deliverables this mission needs." aside={<span className="text-xs text-muted-foreground"><span className="font-mono font-semibold text-foreground">{ok}</span> of {artefacts.length} approved</span>}>
                <ul className="space-y-2">{artefacts.map((art) => { const v = st(art.id); return (
                  <StatusRow key={art.id} dot={ART_DOT[v]} title={art.name} purpose={art.purpose} label={v}
                    control={<Select value={v} onValueChange={(nv) => edit((x) => { x.artefacts[art.id] = nv as ArtefactStatus; })}>
                      <SelectTrigger className={cn("h-8 w-32 text-xs font-medium", ART_TONE[v])} aria-label={`Status of ${art.name}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{(["Missing", "Draft", "Approved"] as const).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                    </Select>} />); })}</ul>
              </Section>); })()}
          </TabsContent>
          <TabsContent value="methods">
            <Section title="Methods" desc="Proven ways of working people can apply in this mission.">
              <ul className="grid gap-2 sm:grid-cols-2">{methods.map((t) => <li key={t.id} className="rounded-lg border bg-card p-3"><div className="text-sm font-medium">{t.name}</div><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.purpose}</p></li>)}</ul>
            </Section>
          </TabsContent>
          <TabsContent value="measures">
            <Section title="Measures" desc="Tracked alongside the mission. They do not change the coverage score, which is 50% assessed practice, 30% approved outputs and 20% practice progress. Live values update from the model; manual values are entered by the programme."
              aside={<div className="flex gap-3 text-[11px] text-muted-foreground"><span className="inline-flex items-center gap-1"><Calculator className="h-3.5 w-3.5 text-primary" />Live</span><span className="inline-flex items-center gap-1"><PencilLine className="h-3.5 w-3.5" />Manual</span></div>}>
              <ul className="space-y-2">{measures.map((d) => { const cur = metricCurrent(m, d); const rag = metricRag(m, d); const unit = d.unit === "%" ? "%" : ` ${d.unit}`; const live = d.kind === "live"; return (
                <li key={d.id} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border p-3", live ? "border-l-4 border-l-primary" : "border-dashed")}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">{d.name}</span>
                      <Badge variant="outline" className={cn("gap-1 text-[10px]", live ? "border-primary/30 bg-primary/10 text-primary" : "text-muted-foreground")}>{live ? <><Calculator className="h-3 w-3" />Live</> : <><PencilLine className="h-3 w-3" />Manual</>}</Badge></div>
                    <div className="mt-0.5 text-xs text-muted-foreground">Target <span className="font-mono">{d.target}{unit}</span></div>
                  </div>
                  <div className="text-right">{live ? <span className={cn("font-mono text-lg font-semibold", rag === "green" && "text-success", rag === "amber" && "text-warning-foreground", rag === "red" && "text-destructive")}>{cur}{unit}</span> : (<>
                    <Input className="h-8 w-24 text-right font-mono text-xs print:hidden" type="number" defaultValue={cur} aria-label={d.name} onBlur={(e) => { const n = Number(e.target.value); if (!Number.isNaN(n)) edit((x) => { x.areaMetricValues[d.id] = n; }); }} />
                    <span className="hidden font-mono text-sm print:inline">{cur}{unit}</span></>)}
                  </div>
                </li>); })}</ul>
            </Section>
                      {(() => { const ks = kpisForMission(m, mission.id); const cs = controlsForMission(m, mission.id); return (
              <Section title="Programme KPIs and controls" desc="From Controls & KPIs. Linked by what they measure or the process they control. Not part of the coverage score."
                aside={<div className="flex gap-2 print:hidden"><Button asChild size="sm" variant="outline"><Link to="/configure" search={{ tab: "kpis" }}>KPIs</Link></Button><Button asChild size="sm" variant="outline"><Link to="/configure" search={{ tab: "controls" }}>Controls</Link></Button></div>}>
                {ks.length + cs.length === 0 ? <p className="text-xs text-muted-foreground">No KPI or control is linked to this mission yet. Add a live KPI or a control on a related process in Controls & KPIs.</p> : (
                  <ul className="space-y-1.5 text-xs">
                    {ks.map((k) => <li key={k.id} className="flex items-center justify-between gap-2 rounded border p-2"><span><Badge variant="outline" className="mr-1.5 text-[10px]">KPI</Badge>{k.name}</span><span className="font-mono">{kpiCurrent(m, k)} {k.unit} <span className="text-muted-foreground">/ {k.direction === "higher" ? "≥" : "≤"} {k.target}</span></span></li>)}
                    {cs.map((c) => <li key={c.id} className="flex items-center justify-between gap-2 rounded border p-2"><span><Badge variant="outline" className="mr-1.5 text-[10px]">Control</Badge>{c.name}</span><span className="text-muted-foreground">{c.frequency}</span></li>)}
                  </ul>)}
              </Section>); })()}
          </TabsContent>
          <TabsContent value="raci" className="space-y-3">
            <Section title="Key roles"><div className="flex flex-wrap gap-1.5">{roles.map((r) => <Badge key={r} variant="secondary" className="font-normal">{r}</Badge>)}</div></Section>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader><TableRow><TableHead>Practice</TableHead>{roleIds.map((id) => <TableHead key={id} className="text-center text-[11px]">{getRole(m, id)?.name ?? id}</TableHead>)}</TableRow></TableHeader>
                <TableBody>{raciActs.map((a) => (
                  <TableRow key={a.name}><TableCell className="text-sm">{a.name}</TableCell>
                    {roleIds.map((r) => { const v = cell(a, r); return <TableCell key={r} className={cn("text-center font-mono", v === "A" && "font-bold text-primary", v === "A" && !getRole(m, r)?.holder && "bg-destructive/15 text-destructive")}>{v}</TableCell>; })}
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
          </TabsContent>
          <TabsContent value="policy" className="space-y-4">
            {policies.map((pol) => (
              <Section key={pol.title} title={pol.title} aside={<Button size="sm" variant="outline" onClick={() => {
                const body = `# ${pol.title}\n\n${pol.statements.map((s, i) => `${i + 1}. ${s}`).join("\n")}`;
                const blob = new Blob([body], { type: "text/markdown" });
                const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${pol.title}.md`; a.click();
              }}><FileDown className="h-4 w-4" />Download</Button>}>
                <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">{pol.statements.map((s) => <li key={s}>{s}</li>)}</ul>
              </Section>
            ))}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}


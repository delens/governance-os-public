import { createFileRoute, Link } from "@tanstack/react-router";
import { controlsForMission, kpisForMission } from "@/domain/engine/links";
import { kpiCurrent } from "@/domain/engine/metrics";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Calculator, FileDown, PencilLine, Printer } from "lucide-react";
import { PageHeader, SevBadge, Stat } from "@/components/gov/ui";
import { EvidenceBadge, GuideBody, GuideDisclosure, GuideMore, GuideToggle } from "@/components/gov/ItemGuide";
import { ReviewBox, ReviewNote } from "@/components/gov/ReviewPanel";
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
import { exposureByOwner, formatMoney, hasCostEstimates } from "@/domain/engine/cost";
import { ownerFocus, ownerFromParam, ownerParam } from "@/domain/engine/owner-focus";
import { activityPct, metricCurrent, metricRag } from "@/domain/engine/practice";
import { getRole } from "@/domain/engine/helpers";
import { areasForMission, MISSIONS, type Mission } from "@/domain/missions";
import { ACTIVITY_STATUSES, methodsForMission, measuresForMission, practicesForMission, type ActivityStatus } from "@/domain/practice";
import type { ArtefactStatus } from "@/domain/types";
import { artefactApprovedWithoutEvidence, deliveryState, effectiveActivity, effectiveArtefact, isAwaitingReview, isReviewApproved, requestActivityStatus, requestArtefactStatus, reviewQueue, type StatusResult } from "@/domain/engine/delivery";
import { KNOWLEDGE_AREAS } from "@/domain/knowledge";
import { accountabilityGuideId, capabilityGuideId, policyGuideId } from "@/domain/item-guides";

/** Money in the open model's currency (read at render; components here re-render when the model changes). */
const money = (n: number): string => formatMoney(useGov.getState().model, n);

export const Route = createFileRoute("/missions")({
  head: () => ({ meta: [
    { title: "Missions · Governance OS" },
    { name: "description", content: "Six outcome missions for your data governance operating model." },
    { property: "og:title", content: "Missions · Governance OS" },
    { property: "og:description", content: "Six outcome missions for your data governance operating model." },
  ] }),
  validateSearch: (s: Record<string, unknown>): { owner?: string } => (typeof s["owner"] === "string" && s["owner"] ? { owner: s["owner"] } : {}),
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
const AWAIT_TONE = { dot: "bg-primary", text: "text-primary", row: "bg-primary/5" };
const covTone = (c: number) => (c >= 70 ? "text-success" : c >= 50 ? "text-warning-foreground" : "text-destructive");

function Section({ title, desc, aside, children }: { title: string; desc?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-2 border-b pb-2 sm:flex sm:justify-between sm:gap-3">
        <div className="min-w-0"><h3 className="text-xs font-semibold uppercase tracking-[0.045em] text-muted-foreground">{title}</h3>{desc && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{desc}</p>}</div>
        {aside && <div className="min-w-0 shrink-0">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

function StatusRow({ id, dot, title, purpose, tone, label, control, open, onOpenChange, warn, review }: { id: string; dot: string; title: string; purpose: string; tone?: string | undefined; label: string; control: ReactNode; open: boolean; onOpenChange: (v: boolean) => void; warn?: string | undefined; review?: "awaiting" | "approved" | "other" }) {
  return (
    <li className={cn("grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-lg border p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]", tone)} data-testid={`row-${id}`}>
      <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", dot)} aria-hidden />
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{purpose}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1"><EvidenceBadge id={id} /><GuideToggle id={id} open={open} onToggle={() => onOpenChange(!open)} /></div>
        {warn && <p className="mt-1.5 text-xs text-warning-foreground" role="status">{warn}</p>}
        {review !== "approved" || open ? <ReviewNote id={id} /> : null}
      </div>
      {review === "awaiting" && <div className="col-span-full"><ReviewBox id={id} name={title} /></div>}
      <div className="col-start-2 shrink-0 sm:col-start-3 sm:row-start-1"><div className="print:hidden">{control}</div><span className="hidden text-xs font-medium print:inline">{label}</span></div>
      {open && <div className="col-span-full border-t pt-3"><GuideBody id={id} interactive /></div>}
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
  const approved = arts.filter((a) => effectiveArtefact(m, a.id) === "Approved").length;
  const noEvidence = arts.filter((a) => artefactApprovedWithoutEvidence(m, a.id)).length;
  return (
    <div className="space-y-6">
      <PageHeader title="Missions" desc="Six jobs the operating model has to get done. Coverage combines assessed practice (50%) with approved outputs (30%) and practice progress (20%). An item counts as done only when its evidence is linked and a second person has approved it. Open a mission to see what each item means and to work the checklist."
        actions={<><Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</Button><Button asChild variant="outline"><Link to="/roadmap">Roadmap & policies</Link></Button></>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Average coverage" value={`${avg}%`} tone={avg >= 70 ? "good" : avg >= 50 ? "warn" : "bad"} sub="across all missions" />
        <Stat label="Strong missions" value={scores.filter((s) => s.status === "Strong").length} sub="coverage ≥ 70%" tone="good" />
        <Stat label="Weak missions" value={scores.filter((s) => s.status === "Weak").length} sub="coverage < 50%" tone="bad" />
        <Stat label="Outputs approved" value={`${approved} / ${arts.length}`} sub={`${arts.filter((a) => (m.artefacts[a.id] ?? "Missing") === "Missing").length} missing${noEvidence ? ` · ${noEvidence} need evidence` : ""}`} />
      </div>
      <ReviewQueue />
      <OwnerCost />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {scores.map((s) => (
          <button key={s.mission.id} type="button" onClick={() => setOpen(s.mission.id)} className="group print-keep-button break-inside-avoid rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" aria-label={`Open ${s.mission.name}`}>
            <Card className="h-full transition-[border-color,box-shadow,background-color] hover:border-primary/40 hover:bg-primary/[0.025] hover:shadow-raised group-active:shadow-card">
              <CardContent className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-semibold">{s.mission.name}</div>
                  <Badge variant="outline" className={cn("text-xs", STATUS_TONE[s.status])}>{s.status}</Badge>
                </div>
                <p className="line-clamp-3 flex-1 text-xs leading-relaxed text-muted-foreground">{s.mission.promise}</p>
                <div className="flex items-center gap-2"><Progress value={s.coverage} className="h-2" aria-label="Coverage" /><span className={cn("w-10 text-right font-mono text-sm font-semibold", covTone(s.coverage))}>{s.coverage}%</span></div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                  <span>Practice {s.assessed ? <><span className="font-mono text-foreground">{s.maturity}</span> / {s.target}</> : <span className="text-foreground" data-testid="practice-not-started">Not started</span>}</span>
                  <span>Outputs <span className="font-mono text-foreground">{s.artefactPct}%</span></span>
                  <span>Progress <span className="font-mono text-foreground">{s.activityPct}%</span></span>
                </div>
              </CardContent>
            </Card>
          </button>
        ))}
      </div>
      {sel && <MissionDetail mission={sel.mission} coverage={sel.coverage} maturity={sel.maturity} assessed={sel.assessed} target={sel.target} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Everything marked done with full evidence that still needs a second person's approval. */
function ReviewQueue() {
  const m = useModel();
  const queue = useMemo(() => reviewQueue(m), [m]);
  const [openId, setOpenId] = useState<string | null>(null);
  if (!queue.length) return null;
  const missionName = (areaId: string) => scoresMissionName(areaId);
  return (
    <section className="rounded-xl border border-primary/30 bg-card p-4 shadow-card" aria-label="Awaiting review" data-testid="review-queue">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Awaiting review ({queue.length})</h2>
        <p className="text-xs text-muted-foreground">Marked done with evidence. They count as fully done once someone other than the owner approves them.</p>
      </div>
      <ul className="mt-3 divide-y">
        {queue.map((q) => (
          <li key={q.id} className="py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0"><div className="text-sm font-medium">{q.name}</div><div className="text-xs text-muted-foreground">{q.type === "practice" ? "Practice" : "Output"} · {missionName(q.areaId)}</div></div>
              <Button size="sm" variant={openId === q.id ? "ghost" : "outline"} className="h-7 text-xs print:hidden" onClick={() => setOpenId(openId === q.id ? null : q.id)}>{openId === q.id ? "Close" : "Review"}</Button>
            </div>
            {openId === q.id && <div className="mt-2"><ReviewBox id={q.id} name={q.name} /></div>}
          </li>
        ))}
      </ul>
    </section>
  );
}

const scoresMissionName = (areaId: string) => {
  const area = KNOWLEDGE_AREAS.find((a) => a.id === areaId);
  return MISSIONS.find((x) => x.id === area?.missionId)?.name ?? "";
};

function MissionDetail({ mission, coverage, maturity, assessed, target, onClose }: { mission: Mission; coverage: number; maturity: number; assessed: boolean; target: number; onClose: () => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const toggleOpen = (id: string, o: boolean) => setOpenIds((prev) => { const n = new Set(prev); if (o) n.add(id); else n.delete(id); return n; });
  const areas = areasForMission(mission.id);
  const artefacts = areas.flatMap((a) => a.artefacts);
  const capabilities = [...new Set(areas.flatMap((a) => a.capabilities))];
  const roles = [...new Set(areas.flatMap((a) => a.roles))];
  const raciActs = areas.flatMap((a) => a.activities);
  const practices = practicesForMission(mission.id);
  const methods = methodsForMission(mission.id);
  const measures = measuresForMission(mission.id);
  const roleIds = [...new Set(raciActs.flatMap((a) => [a.A, ...a.R, ...a.C, ...a.I]))];
  const cell = (act: (typeof raciActs)[number], rid: string) => (act.A === rid ? "A" : act.R.includes(rid) ? "R" : act.C.includes(rid) ? "C" : act.I.includes(rid) ? "I" : "");
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Keyboard: focus lands on Close when the panel opens, and Escape closes it.
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCloseRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-overlay/40 backdrop-blur-[1px] print:static print:bg-transparent print:backdrop-blur-none" onClick={onClose}>
      <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l bg-background p-4 shadow-overlay animate-in slide-in-from-right-2 fade-in-0 duration-200 motion-reduce:animate-none sm:p-5 print:h-auto print:max-w-none print:border-0 print:shadow-none" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={mission.name}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{mission.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{mission.promise}</p>
            <p className="mt-1 text-xs text-muted-foreground">{mission.includes}</p>
          </div>
          <Button ref={closeRef} variant="ghost" size="sm" className="print:hidden" onClick={onClose}>Close</Button>
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline">Coverage {coverage}%</Badge>
          <Badge variant="outline">{assessed ? `Practice ${maturity} / target ${target}` : `Practice not started (target ${target})`}</Badge>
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
            {(() => { const list = practices; const unverified = list.filter((x) => effectiveActivity(m, x.id) === "done_unverified"); const done = list.filter((x) => effectiveActivity(m, x.id) === "done").length; const pct = activityPct(m, mission.id); return (
              <Section title="Practice checklist" desc="Open an item to see what it means, how to do it and what proves it. Done needs every point ticked, evidence linked and a reviewer's approval."
                aside={<div className="flex items-center gap-2 text-xs"><span className="text-muted-foreground">{done} of {list.length} delivered</span><Progress value={pct} className="h-1.5 w-20" aria-label="Practice progress" /><span className={cn("font-mono font-semibold", covTone(pct))}>{pct}%</span></div>}>
                {unverified.length > 0 && (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs leading-relaxed" role="status">
                    <span>{unverified.length} item{unverified.length > 1 ? "s are" : " is"} marked Done but {unverified.length > 1 ? "have" : "has"} no evidence yet, so {unverified.length > 1 ? "they count" : "it counts"} as in progress. Open {unverified.length > 1 ? "each" : "it"}, tick what is done and link the evidence.</span>
                    <Button size="sm" variant="outline" className="h-7 text-xs print:hidden" onClick={() => setOpenIds(new Set(unverified.map((x) => x.id)))}>Show {unverified.length > 1 ? "them" : "it"}</Button>
                  </div>)}
                {capabilities.length > 0 && <div className="mb-3"><div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">What good looks like</div><ul className="space-y-2">{capabilities.map((c) => <li key={c} className="rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed"><GuideDisclosure id={capabilityGuideId(c)}><span className="font-medium text-foreground">{c}</span></GuideDisclosure></li>)}</ul></div>}
                <ul className="space-y-2">{list.map((act) => { const eff = effectiveActivity(m, act.id); const v: ActivityStatus = (m.activityStatus ?? {})[act.id] ?? "not_started"; const unv = eff === "done_unverified"; const waiting = eff === "awaiting_review"; const tone = unv ? { dot: "bg-warning", text: "text-warning-foreground", row: "bg-warning/10" } : waiting ? AWAIT_TONE : ACT_TONE[v]; const label = unv ? "Done – evidence missing" : waiting ? "Awaiting review" : ACTIVITY_STATUSES.find((x) => x.id === v)?.label ?? v; const ds = deliveryState(m, act.id); return (
                  <StatusRow key={act.id} id={act.id} dot={tone.dot} tone={tone.row} title={act.name} purpose={act.purpose} label={label} open={openIds.has(act.id)} onOpenChange={(o) => toggleOpen(act.id, o)} review={waiting ? "awaiting" : isReviewApproved(m, act.id) ? "approved" : "other"}
                    warn={unv ? `Marked Done, but evidence is missing (points ${ds.criteriaDone}/${ds.criteriaTotal}, evidence ${ds.evidenceDone}/${ds.evidenceTotal}). It counts as in progress until you add it.` : undefined}
                    control={<Select value={v} onValueChange={(nv) => { let res: StatusResult = { ok: true }; edit((x) => { res = requestActivityStatus(x, act.id, nv as ActivityStatus); }); if (!res.ok) { toggleOpen(act.id, true); toast.warning("Can't mark this Done yet", { description: res.reason }); } }}>
                      <SelectTrigger className={cn("h-8 text-xs font-medium", unv ? "w-48" : waiting ? "w-40" : "w-32", tone.text)} aria-label={`Status of ${act.name}`}><SelectValue>{label}</SelectValue></SelectTrigger>
                      <SelectContent>{ACTIVITY_STATUSES.map((o) => <SelectItem key={o.id} value={o.id}>{o.id === "done" && unv ? "Done – evidence missing" : o.id === "done" && waiting ? "Awaiting review" : o.label}</SelectItem>)}</SelectContent>
                    </Select>} />); })}</ul>
              </Section>); })()}
          </TabsContent>
          <TabsContent value="outputs">
            {(() => { const eff = (id: string) => effectiveArtefact(m, id); const ok = artefacts.filter((x) => eff(x.id) === "Approved").length; const unverified = artefacts.filter((x) => artefactApprovedWithoutEvidence(m, x.id)); return (
              <Section title="Outputs" desc="Documents and other deliverables this mission needs. Approved needs every point ticked, evidence linked and a reviewer's approval." aside={<span className="text-xs text-muted-foreground"><span className="font-mono font-semibold text-foreground">{ok}</span> of {artefacts.length} approved with evidence</span>}>
                {unverified.length > 0 && (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs leading-relaxed" role="status">
                    <span>{unverified.length} output{unverified.length > 1 ? "s are" : " is"} marked Approved without evidence, so {unverified.length > 1 ? "they count" : "it counts"} as a draft. Open {unverified.length > 1 ? "each" : "it"} and link the evidence.</span>
                    <Button size="sm" variant="outline" className="h-7 text-xs print:hidden" onClick={() => setOpenIds(new Set(unverified.map((x) => x.id)))}>Show {unverified.length > 1 ? "them" : "it"}</Button>
                  </div>)}
                <ul className="space-y-2">{artefacts.map((art) => { const stored: ArtefactStatus = m.artefacts[art.id] ?? "Missing"; const unv = artefactApprovedWithoutEvidence(m, art.id); const waiting = isAwaitingReview(m, art.id); const shown = eff(art.id); const dot = unv ? "bg-warning" : waiting ? AWAIT_TONE.dot : ART_DOT[stored]; const label = unv ? "Approved – evidence missing" : waiting ? "Awaiting review" : stored; const ds = deliveryState(m, art.id); return (
                  <StatusRow key={art.id} id={art.id} dot={dot} tone={unv ? "bg-warning/10" : waiting ? AWAIT_TONE.row : undefined} title={art.name} purpose={art.purpose} label={label} open={openIds.has(art.id)} onOpenChange={(o) => toggleOpen(art.id, o)} review={waiting ? "awaiting" : isReviewApproved(m, art.id) ? "approved" : "other"}
                    warn={unv ? `Marked Approved, but evidence is missing (points ${ds.criteriaDone}/${ds.criteriaTotal}, evidence ${ds.evidenceDone}/${ds.evidenceTotal}). It counts as a draft until you add it.` : undefined}
                    control={<Select value={stored} onValueChange={(nv) => { let res: StatusResult = { ok: true }; edit((x) => { res = requestArtefactStatus(x, art.id, nv as ArtefactStatus); }); if (!res.ok) { toggleOpen(art.id, true); toast.warning("Can't approve this yet", { description: res.reason }); } }}>
                      <SelectTrigger className={cn("h-8 text-xs font-medium", unv ? "w-52" : waiting ? "w-40" : "w-32", unv ? "text-warning-foreground" : waiting ? AWAIT_TONE.text : ART_TONE[shown])} aria-label={`Status of ${art.name}`}><SelectValue>{label}</SelectValue></SelectTrigger>
                      <SelectContent>{(["Missing", "Draft", "Approved"] as const).map((o) => <SelectItem key={o} value={o}>{o === "Approved" && unv ? "Approved – evidence missing" : o === "Approved" && waiting ? "Awaiting review" : o}</SelectItem>)}</SelectContent>
                    </Select>} />); })}</ul>
              </Section>); })()}
          </TabsContent>
          <TabsContent value="methods">
            <Section title="Methods" desc="Proven ways of working people can apply in this mission.">
              <ul className="space-y-2">{methods.map((t) => <li key={t.id} className="rounded-lg border bg-card p-3"><GuideDisclosure id={t.id}><span className="block text-sm font-medium">{t.name}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{t.purpose}</span></GuideDisclosure></li>)}</ul>
            </Section>
          </TabsContent>
          <TabsContent value="measures">
            <Section title="Measures" desc="Tracked alongside the mission. They do not change the coverage score, which is 50% assessed practice, 30% approved outputs and 20% practice progress. Live values update from the model; manual values are entered by the programme."
              aside={<div className="flex gap-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><Calculator className="h-3.5 w-3.5 text-primary" />Live</span><span className="inline-flex items-center gap-1"><PencilLine className="h-3.5 w-3.5" />Manual</span></div>}>
              <ul className="space-y-2">{measures.map((d) => { const cur = metricCurrent(m, d); const rag = metricRag(m, d); const unit = d.unit === "%" ? "%" : ` ${d.unit}`; const live = d.kind === "live"; return (
                <li key={d.id} className={cn("rounded-lg border p-3", live ? "border-l-4 border-l-primary" : "border-dashed")}>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">{d.name}</span>
                      <Badge variant="outline" className={cn("gap-1 text-xs", live ? "border-primary/30 bg-primary/10 text-primary" : "text-muted-foreground")}>{live ? <><Calculator className="h-3 w-3" />Live</> : <><PencilLine className="h-3 w-3" />Manual</>}</Badge></div>
                    <div className="mt-0.5 text-xs text-muted-foreground">Target <span className="font-mono">{d.target}{unit}</span></div>
                  </div>
                  <div className="text-right">{live ? <span className={cn("font-mono text-lg font-semibold", rag === "green" && "text-success", rag === "amber" && "text-warning-foreground", rag === "red" && "text-destructive")}>{cur}{unit}</span> : (<>
                    <Input className="h-8 w-24 text-right font-mono text-xs print:hidden" type="number" defaultValue={cur} aria-label={d.name} onBlur={(e) => { const n = Number(e.target.value); if (!Number.isNaN(n)) edit((x) => { x.areaMetricValues[d.id] = n; }); }} />
                    <span className="hidden font-mono text-sm print:inline">{cur}{unit}</span></>)}
                  </div>
                  </div>
                  <div className="mt-1"><GuideMore id={d.id} /></div>
                </li>); })}</ul>
            </Section>
                      {(() => { const ks = kpisForMission(m, mission.id); const cs = controlsForMission(m, mission.id); return (
              <Section title="Programme KPIs and controls" desc="From Controls & KPIs. Linked by what they measure or the process they control. Not part of the coverage score."
                aside={<div className="flex gap-2 print:hidden"><Button asChild size="sm" variant="outline"><Link to="/configure" search={{ tab: "kpis" }}>KPIs</Link></Button><Button asChild size="sm" variant="outline"><Link to="/configure" search={{ tab: "controls" }}>Controls</Link></Button></div>}>
                {ks.length + cs.length === 0 ? <p className="text-xs text-muted-foreground">No KPI or control is linked to this mission yet. Add a live KPI or a control on a related process in Controls & KPIs.</p> : (
                  <ul className="space-y-1.5 text-xs">
                    {ks.map((k) => <li key={k.id} className="flex items-center justify-between gap-2 rounded border p-2"><span><Badge variant="outline" className="mr-1.5 text-xs">KPI</Badge>{k.name}</span><span className="font-mono">{kpiCurrent(m, k)} {k.unit} <span className="text-muted-foreground">/ {k.direction === "higher" ? "≥" : "≤"} {k.target}</span></span></li>)}
                    {cs.map((c) => <li key={c.id} className="flex items-center justify-between gap-2 rounded border p-2"><span><Badge variant="outline" className="mr-1.5 text-xs">Control</Badge>{c.name}</span><span className="text-muted-foreground">{c.frequency}</span></li>)}
                  </ul>)}
              </Section>); })()}
          </TabsContent>
          <TabsContent value="raci" className="space-y-3">
            <Section title="Key roles"><div className="flex flex-wrap gap-1.5">{roles.map((r) => <Badge key={r} variant="secondary" className="font-normal">{r}</Badge>)}</div></Section>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader><TableRow><TableHead>Practice</TableHead>{roleIds.map((id) => <TableHead key={id} className="text-center text-xs">{getRole(m, id)?.name ?? id}</TableHead>)}</TableRow></TableHeader>
                <TableBody>{raciActs.map((a) => (
                  <TableRow key={a.name}><TableCell className="text-sm">{a.name}</TableCell>
                    {roleIds.map((r) => { const v = cell(a, r); return <TableCell key={r} className={cn("text-center font-mono", v === "A" && "font-bold text-primary", v === "A" && !getRole(m, r)?.holder && "bg-destructive/15 text-destructive")}>{v}</TableCell>; })}
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
            <Section title="What each accountability means" desc="Open one to see what the accountable role has to do and what shows it was done.">
              <ul className="space-y-2">{areas.flatMap((ar) => ar.activities.map((a) => ({ ar, a }))).map(({ ar, a }) => <li key={`${ar.id}-${a.name}`} className="rounded-lg border bg-card p-3"><GuideDisclosure id={accountabilityGuideId(ar.id, a.name)}><span className="block text-sm font-medium">{a.name}</span><span className="block text-xs text-muted-foreground">Accountable: {getRole(m, a.A)?.name ?? a.A}</span></GuideDisclosure></li>)}</ul>
            </Section>
          </TabsContent>
          <TabsContent value="policy" className="space-y-4">
            {areas.map((ar) => ({ ar, pol: ar.policy })).map(({ ar, pol }) => (
              <Section key={pol.title} title={pol.title} aside={<Button size="sm" variant="outline" onClick={() => {
                const body = `# ${pol.title}\n\n${pol.statements.map((s, i) => `${i + 1}. ${s}`).join("\n")}`;
                const blob = new Blob([body], { type: "text/markdown" });
                const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${pol.title}.md`; a.click();
              }}><FileDown className="h-4 w-4" />Download</Button>}>
                <ul className="space-y-2">{pol.statements.map((s, i) => <li key={s} className="rounded-lg border bg-card p-3 text-sm leading-relaxed"><GuideDisclosure id={policyGuideId(ar.id, i + 1)}><span>{s}</span></GuideDisclosure></li>)}</ul>
              </Section>
            ))}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}


/** The monthly cost of poor data quality by accountable owner, so each owner sees the figure that is theirs. */
function OwnerCost() {
  const m = useModel();
  const owners = useMemo(() => (hasCostEstimates(m) ? exposureByOwner(m) : []), [m]);
  const { owner: ownerP } = Route.useSearch();
  const [picked, setPicked] = useState<string | null | undefined>(ownerP !== undefined ? ownerFromParam(ownerP) : undefined);
  // Arriving from a finding on Review: open that owner's panel and bring it into view.
  useEffect(() => {
    if (ownerP === undefined) return;
    setPicked(ownerFromParam(ownerP));
    const t = window.setTimeout(() => document.getElementById("owner-focus")?.scrollIntoView({ block: "start" }), 50);
    return () => window.clearTimeout(t);
  }, [ownerP]);
  if (!owners.length && picked === undefined) return null;
  const max = owners[0]?.cost || 1;
  const key = (id: string | null) => id ?? "none";
  return (
    <Section title="Cost of poor data quality by owner" desc="Monthly estimates from open issues and failing rules, under the person accountable for the data. Pick an owner to see everything that sits with them." aside={<Button asChild variant="link" size="sm" className="h-auto px-0 text-xs"><Link to="/dq-issues" search={{ tab: "scorecard" }}>Quality scorecard →</Link></Button>}>
      <ul className={cn("grid gap-2 sm:grid-cols-2", owners.length === 4 || owners.length >= 7 ? "xl:grid-cols-4" : "lg:grid-cols-3")} data-testid="owner-cost">
        {owners.map((o) => {
          const on = picked !== undefined && key(picked) === key(o.ownerRoleId);
          return (
            <li key={key(o.ownerRoleId)}>
              <button type="button" aria-expanded={on} aria-controls="owner-focus" onClick={() => setPicked(on ? undefined : o.ownerRoleId)}
                className={cn("w-full rounded-lg border bg-card p-4 text-left text-xs shadow-xs transition-[border-color,background-color,box-shadow] hover:border-primary/30 hover:bg-muted/40 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", on && "border-primary bg-primary/5")}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className={cn("min-w-0 truncate text-sm font-semibold", !o.ownerRoleId && "text-destructive")}>{o.owner}</span>
                  <span className="shrink-0 font-mono text-sm font-semibold">{money(o.cost)}</span>
                </div>
                <div className="mt-3 h-2 rounded-full bg-muted"><div className={cn("h-2 rounded-full", o.ownerRoleId ? "bg-[var(--chart-4)]" : "bg-destructive")} style={{ width: `${Math.max(4, (o.cost / max) * 100)}%` }} /></div>
                <div className="mt-3 text-xs text-muted-foreground">{o.count} item{o.count === 1 ? "" : "s"} a month{!o.ownerRoleId ? " · name an owner so someone answers for it" : ""} · <span className="text-foreground underline-offset-2 hover:underline">{on ? "Hide" : "Show"} details</span></div>
              </button>
            </li>
          );
        })}
      </ul>
      {picked !== undefined && <OwnerFocusPanel ownerRoleId={picked} onClose={() => setPicked(undefined)} />}
    </Section>
  );
}

function OwnerFocusPanel({ ownerRoleId, onClose }: { ownerRoleId: string | null; onClose: () => void }) {
  const m = useModel();
  const f = useMemo(() => ownerFocus(m, ownerRoleId), [m, ownerRoleId]);
  const none = !ownerRoleId;
  const List = ({ title, empty, children, more }: { title: string; empty: string; children: ReactNode[]; more?: ReactNode }) => (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between gap-2"><h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title} ({children.length})</h3>{more}</div>
      {children.length ? <ul className="space-y-1 text-xs">{children}</ul> : <p className="text-xs text-muted-foreground">{empty}</p>}
    </div>
  );
  return (
    <div id="owner-focus" data-testid="owner-focus" className="mt-3 rounded-md border border-primary/30 bg-card p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{none ? "Nobody answers for these" : <>{f.owner}{f.holder ? <span className="font-normal text-muted-foreground"> · {f.holder}</span> : <span className="font-normal text-destructive"> · vacant</span>}</>}</h3>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onClose}>Close</Button>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{none ? "Cost, issues and data with no accountable owner. Naming one owner closes several of these at once." : (f.cost ? `${money(f.cost)} a month in open issues and failing rules, plus the data, findings and reviews that sit with this role.` : "No monthly cost in open issues or failing rules. The data, findings and reviews that sit with this role are below.")}</p>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <List title="Cost items" empty="No costed items.">{f.costItems.map((i) => (
          <li key={i.kind + i.id} className="flex items-baseline justify-between gap-2"><span className="min-w-0">{i.label}</span><span className="shrink-0 font-mono">{money(i.cost)}</span></li>
        ))}</List>
        <List title="Open issues" empty="No open issues." more={<Link to="/dq-issues" search={{ owner: ownerParam(f.ownerRoleId), open: true }} data-testid="owner-issues-link" className="text-xs underline-offset-2 hover:underline">See these on Quality →</Link>}>{f.issues.map((i) => (
          <li key={i.id}><span className="font-mono text-muted-foreground">{i.id}</span> {i.title} <span className="text-muted-foreground">· {i.stage}</span></li>
        ))}</List>
        <List title={none ? "Critical data with no owner" : "Critical data they own"} empty={none ? "Every critical data element has an owner." : "None."} more={<Link to="/catalog" className="text-xs underline-offset-2 hover:underline">Catalogue →</Link>}>{f.cdes.map((c) => (
          <li key={c.id} className={cn("inline-block rounded border px-1.5 py-0.5 mr-1", none && "border-destructive/40 text-destructive")}>{c.name}</li>
        ))}</List>
        <List title="Findings" empty="No open findings point here." more={<Link to="/validate" search={{ owner: ownerParam(ownerRoleId) }} className="text-xs underline-offset-2 hover:underline" data-testid="owner-review-link">See these on Review →</Link>}>{f.findings.map((w, i) => (
          <li key={i} className="flex items-start gap-2"><SevBadge s={w.severity} /><span className="min-w-0">{w.title}</span></li>
        ))}</List>
        {!none && <List title="Their work awaiting review" empty="Nothing of theirs is waiting for a reviewer.">{f.reviews.map((r) => (
          <li key={r.id}>{r.name} <span className="text-muted-foreground">· {r.type === "practice" ? "Practice" : "Output"}</span></li>
        ))}</List>}
      </div>
    </div>
  );
}

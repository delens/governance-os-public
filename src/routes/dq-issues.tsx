import { FieldHelp } from "@/components/gov/help";
import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ChevronRight, Plus, X } from "lucide-react";
import { PageHeader, RoleSelect, SevBadge, Stat } from "@/components/gov/ui";
import { tabSearch } from "@/lib/gov-utils";
import { EmptyState } from "@/components/gov/help";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { CostField } from "@/components/gov/CostField";
import { applyCost, dqExposure, formatMoney } from "@/domain/engine/cost";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { bandStatus, closeBlocker, effectivePassRate, linkBands, rulesForCde, suggestedRemediation } from "@/domain/engine/dq";
import { getRole, roleLabel } from "@/domain/engine/helpers";
import { issueOwnerOf, ownerFromParam } from "@/domain/engine/owner-focus";
import { DQ_STAGES, type DQIssue, type ModelState, type Severity, ISSUE_ROOT_CAUSES, type IssueRootCause } from "@/domain/types";
import { toast } from "sonner";
const DqScorecard = lazy(() => import("@/components/gov/DqScorecard").then((x) => ({ default: x.DqScorecard })));
import { StackTable } from "@/components/gov/StackTable";
import { fmtDay, fmtDayTime } from "@/lib/dates";
import { usePhoneWidth } from "@/lib/paging";

/** The Closed column on the board shows the latest few; the rest open on request. */
const CLOSED_PREVIEW = 3;

export const Route = createFileRoute("/dq-issues")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; owner?: string; open?: true; issue?: string } => ({
    ...tabSearch(s),
    ...(typeof s["owner"] === "string" && s["owner"] ? { owner: s["owner"] } : {}),
    ...(typeof s["issue"] === "string" && s["issue"] ? { issue: s["issue"].slice(0, 80) } : {}),
    ...(s["open"] === true || s["open"] === "true" || s["open"] === "1" || s["open"] === 1 ? { open: true as const } : {}),
  }),
  head: () => ({ meta: [
    { title: "Quality · Governance OS" },
    { name: "description", content: "Track data quality issues on critical data elements through their lifecycle and SLAs." },
    { property: "og:title", content: "Quality · Governance OS" },
    { property: "og:description", content: "Track data quality issues on critical data elements through their lifecycle and SLAs." },
  ] }),
  component: DqIssues,
});

const SLA_DAYS: Record<Severity, number> = { critical: 3, high: 5, medium: 10, low: 15 };

function slaStatus(i: DQIssue, now = Date.now()): { label: string; tone: "ok" | "warn" | "bad" | "done" } {
  if (i.stage === "Closed") return { label: "Closed", tone: "done" };
  const days = (new Date(i.slaDue).getTime() - now) / 86400000;
  if (days < 0) return { label: `Breached ${Math.ceil(-days)}d`, tone: "bad" };
  if (days < 1.5) return { label: `Due in ${Math.max(0, Math.round(days * 24))}h`, tone: "warn" };
  return { label: `Due in ${Math.round(days)}d`, tone: "ok" };
}
/** Key figures for the top of the Quality page: severity mix, deadlines coming up, estimated cost and time to close. */
function issueFigures(m: ModelState, now = Date.now()) {
  const open = m.dqIssues.filter((i) => i.stage !== "Closed");
  const closed = m.dqIssues.filter((i) => i.stage === "Closed");
  const days = closed.map((i) => {
    const end = [...i.history].reverse().find((h) => h.stage === "Closed")?.at;
    const d = end ? (Date.parse(end) - Date.parse(i.opened)) / 86400000 : NaN;
    return Number.isFinite(d) && d >= 0 ? d : null;
  }).filter((d): d is number => d !== null).sort((a, b) => a - b);
  const mid = days.length ? (days.length % 2 ? days[(days.length - 1) / 2]! : (days[days.length / 2 - 1]! + days[days.length / 2]!) / 2) : null;
  const est = open.filter((i) => typeof i.costPerMonth === "number" && i.costPerMonth > 0);
  return {
    critical: open.filter((i) => i.severity === "critical").length,
    high: open.filter((i) => i.severity === "high").length,
    dueSoon: open.filter((i) => slaStatus(i, now).tone === "warn").length,
    cost: est.reduce((a, i) => a + (i.costPerMonth ?? 0), 0),
    estimated: est.length,
    rulesCost: dqExposure(m).items.filter((x) => x.kind === "rule").reduce((t, x) => t + x.cost, 0),
    closed: closed.length,
    medianDays: mid === null ? null : Math.max(1, Math.round(mid)),
  };
}
const TONE = { ok: "text-success", warn: "text-warning-foreground font-semibold", bad: "text-destructive font-semibold", done: "text-muted-foreground" };
/** Effective owner: the issue's owner, otherwise the CDE's accountable owner. */
const ownerOf = (m: ModelState, i: DQIssue) => issueOwnerOf(m, i);

function DqIssues() {
  const m = useModel();
  const { tab, owner: ownerP, open: openP, issue: issueP } = Route.useSearch();
  const openOnly = openP === true;
  const ownerId = ownerP !== undefined ? ownerFromParam(ownerP) : undefined;
  const ownerName = ownerId === undefined ? "" : ownerId === null ? "No owner" : m.roles.find((r) => r.id === ownerId)?.name ?? ownerId;
  const navigate = Route.useNavigate();
  const advance = useGov((s) => s.advanceIssue);
  const [open, setOpen] = useState<string | null>(issueP ?? null);
  // An address like /dq-issues?issue=ID (from Quick search) opens that issue; closing it drops the id from the address.
  useEffect(() => { if (issueP) setOpen(issueP); }, [issueP]);
  const [logOpen, setLogOpen] = useState(false);
  const [sev, setSev] = useState<"all" | Severity>("all");
  const issues = useMemo(() => m.dqIssues.filter((i) => (sev === "all" || i.severity === sev) && (ownerId === undefined || ownerOf(m, i) === ownerId) && (!openOnly || i.stage !== "Closed")), [m, sev, ownerId, openOnly]);
  // Table order: open issues by deadline (breached first), then the closed ones, folded away until asked for.
  const [showClosed, setShowClosed] = useState(false);
  const openRows = useMemo(() => issues.filter((i) => i.stage !== "Closed").sort((a, b) => Date.parse(a.slaDue) - Date.parse(b.slaDue)), [issues]);
  const closedRows = useMemo(() => issues.filter((i) => i.stage === "Closed"), [issues]);
  const tableRows = showClosed ? [...openRows, ...closedRows] : openRows;
  const unowned = m.dqIssues.filter((i) => i.stage !== "Closed" && !ownerOf(m, i)).length;
  const openCount = m.dqIssues.filter((i) => i.stage !== "Closed").length;
  const breached = m.dqIssues.filter((i) => slaStatus(i).tone === "bad").length;
  const cde = (id: string) => m.cdes.find((c) => c.id === id);
  const figures = useMemo(() => issueFigures(m), [m]);
  const phone = usePhoneWidth();
  const [allClosed, setAllClosed] = useState(false);
  const doAdvance = (i: DQIssue) => {
    if (advance(i.id)) toast.success(`${i.id} → ${DQ_STAGES[DQ_STAGES.indexOf(i.stage) + 1]}`);
    else { toast.error("Not closed yet", { description: closeBlocker(i) ?? "This issue cannot move on." }); setOpen(i.id); }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Quality" desc="Single issue log for critical data elements: lifecycle Logged → Triage → Assigned → Remediation → Validation → Closed, with SLAs by severity and owners derived from CDE ownership."
        actions={<Button onClick={() => setLogOpen(true)}><Plus className="h-4 w-4" />Log new issue</Button>} />
      <div data-testid="quality-figures" className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-5">
        <Stat label="Open issues" value={openCount} sub={`${figures.critical} critical, ${figures.high} high`} tone={figures.critical ? "bad" : openCount ? "warn" : "good"} />
        <Stat label="Past the deadline" value={breached} sub={figures.dueSoon ? `${figures.dueSoon} more due in the next 36 hours` : "none due in the next 36 hours"} tone={breached ? "bad" : figures.dueSoon ? "warn" : "good"} />
        <Stat label="Open with no owner" value={unowned} sub={unowned ? "nobody is answerable yet" : "every open issue has an owner"} tone={unowned ? "bad" : "good"} />
        <Stat label="Cost while open" value={figures.estimated ? `${formatMoney(m, figures.cost)}` : "—"} sub={figures.estimated ? <>{figures.estimated === openCount ? `per month from all ${openCount} open issues` : `per month from ${figures.estimated} of ${openCount} open issues`}{figures.rulesCost > 0 && <span data-testid="rules-cost" className="block"><Link to="/dq-issues" search={{ tab: "scorecard" } as never} className="text-primary underline underline-offset-2">failing rules</Link> add {formatMoney(m, figures.rulesCost)} ({formatMoney(m, figures.cost + figures.rulesCost)} in all)</span>}</> : "no estimates yet"} />
        <div className="col-span-2 lg:col-span-1 [&>*]:h-full"><Stat label="Closed" value={figures.closed} sub={figures.medianDays !== null ? `median ${figures.medianDays} day${figures.medianDays === 1 ? "" : "s"} from logged to closed` : "none closed yet"} /></div>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-card p-2 text-sm shadow-xs">
        {unowned > 0 && ownerId === undefined
          ? <Link to="/dq-issues" search={{ owner: "none", open: true }} data-testid="unowned-issues-link" className={cn(badgeVariants({ variant: "outline" }), "border-destructive/40 text-destructive hover:bg-destructive/10")}>{unowned} without owner →</Link>
          : <Badge variant="outline">{unowned} without owner</Badge>}
        {ownerId !== undefined && (
          <button type="button" data-testid="issue-owner-filter" onClick={() => void navigate({ search: { ...(tab ? { tab } : {}), ...(openOnly ? { open: true as const } : {}) }, replace: true })} aria-label={`Clear the owner filter: ${ownerName}`}
            className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary hover:bg-primary/20">
            Owner: {ownerName} <X className="h-3 w-3" />
          </button>
        )}
        <button type="button" data-testid="open-only" aria-pressed={openOnly}
          onClick={() => void navigate({ search: { ...(tab ? { tab } : {}), ...(ownerP ? { owner: ownerP } : {}), ...(openOnly ? {} : { open: true as const }) }, replace: true })}
          className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", openOnly ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted")}>
          Open only
        </button>
        <div className="ml-auto flex items-center gap-2"><span className="text-xs text-muted-foreground">Severity</span>
          <Select value={sev} onValueChange={(v) => setSev(v as typeof sev)}>
            <SelectTrigger className="h-8 w-32 text-xs" aria-label="Filter by severity"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All</SelectItem>{(["critical", "high", "medium", "low"] as const).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <Tabs value={tab === "board" || tab === "scorecard" ? tab : "table"} onValueChange={(v) => void navigate({ search: { tab: v, ...(ownerP ? { owner: ownerP } : {}), ...(openOnly ? { open: true as const } : {}) }, replace: true })}>
        <TabsList><TabsTrigger value="table">Table</TabsTrigger><TabsTrigger value="board">Kanban</TabsTrigger><TabsTrigger value="scorecard">Scorecard</TabsTrigger></TabsList>
        <TabsContent value="scorecard"><Suspense fallback={<div className="h-64 animate-pulse rounded-md bg-muted/40" aria-label="Loading scorecard" role="img" />}><DqScorecard m={m} /></Suspense></TabsContent>
        <TabsContent value="table">
          {m.dqIssues.length === 0 ? (
            <EmptyState title="No data issues logged" body="Log a problem you have seen in your data, such as a missing delivery country on orders. Each issue gets an owner, a severity and a deadline."
              action={m.cdes.length > 0
                ? <Button onClick={() => setLogOpen(true)}><Plus className="h-4 w-4" />Log your first issue</Button>
                : <Button asChild><Link to="/catalog" search={{ tab: "lineage" }}><Plus className="h-4 w-4" />Add a critical data element first</Link></Button>}
              hint={m.cdes.length > 0 ? "Pick the critical data element it affects." : "Issues are linked to a critical data element, so add one before logging."} />
          ) : (
          <Card><CardContent className="overflow-x-auto p-0">
            {phone ? (
              <ul className="divide-y divide-border/80" data-testid="issues-phone-list">
                {tableRows.map((i) => {
                  const st = slaStatus(i);
                  const own = ownerOf(m, i);
                  return (
                    <li key={i.id} className="flex items-start gap-3 p-3" data-testid="issue-phone-row">
                      <div className="min-w-0 flex-1 space-y-1">
                        <button type="button" className="text-left text-sm font-medium hover:underline focus-visible:underline focus-visible:outline-none" onClick={() => setOpen(i.id)}>{i.title}</button>
                        <p className="text-xs text-muted-foreground"><span className="font-mono">{i.id}</span> · {cde(i.cdeId)?.name ?? "No data element"}{i.report ? ` · ${i.report}` : ""}</p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <SevBadge s={i.severity} />
                          <Badge variant="outline" className="text-xs">{i.stage}</Badge>
                          <span className={cn(!own && "font-semibold text-destructive")}>{own ? getRole(m, own)?.name : "Unassigned"}</span>
                          <span className={cn("whitespace-nowrap", TONE[st.tone])}>{st.label}</span>
                        </div>
                      </div>
                      {i.stage !== "Closed" && <Button size="sm" variant="outline" className="shrink-0" aria-label={`Advance ${i.id}`} onClick={() => doAdvance(i)}>Advance<ChevronRight className="h-3 w-3" /></Button>}
                    </li>
                  );
                })}
              </ul>
            ) : (
            <StackTable>
              <TableHeader><TableRow><TableHead>ID</TableHead><TableHead>Issue</TableHead><TableHead>CDE</TableHead><TableHead>Report</TableHead><TableHead>Severity</TableHead><TableHead>Stage</TableHead><TableHead>Owner</TableHead><TableHead>SLA</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {tableRows.map((i) => {
                  const st = slaStatus(i);
                  const own = ownerOf(m, i);
                  return (
                    <TableRow key={i.id} className="cursor-pointer" onClick={() => setOpen(i.id)}>
                      <TableCell className="whitespace-nowrap font-mono text-xs">{i.id}</TableCell>
                      <TableCell className="max-w-72 text-sm font-medium"><button type="button" className="text-left hover:underline focus-visible:underline focus-visible:outline-none" onClick={(e) => { e.stopPropagation(); setOpen(i.id); }}>{i.title}</button></TableCell>
                      <TableCell className="text-xs">{cde(i.cdeId)?.name}</TableCell>
                      <TableCell className="text-xs">{i.report}</TableCell>
                      <TableCell><SevBadge s={i.severity} /></TableCell>
                      <TableCell><Badge variant="outline" className="text-xs">{i.stage}</Badge></TableCell>
                      <TableCell className={cn("text-xs", !own && "font-semibold text-destructive")}>{own ? getRole(m, own)?.name : "Unassigned"}{!i.ownerRoleId && own && <span className="text-muted-foreground"> (CDE owner)</span>}</TableCell>
                      <TableCell className={cn("whitespace-nowrap text-xs", TONE[st.tone])}>{st.label}</TableCell>
                      <TableCell>{i.stage !== "Closed" && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={(e) => { e.stopPropagation(); doAdvance(i); }}>Advance<ChevronRight className="h-3 w-3" /></Button>}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </StackTable>
            )}
            {openRows.length === 0 && <p className="p-4 text-sm text-muted-foreground" data-testid="no-open-issues">No open issues{sev !== "all" || ownerId !== undefined ? " for this filter" : ""}.</p>}
            {closedRows.length > 0 && (
              <div className="border-t p-2 text-center">
                <Button variant="ghost" size="sm" className="text-xs" data-testid="toggle-closed" aria-expanded={showClosed} onClick={() => setShowClosed((v) => !v)}>
                  {showClosed ? "Hide closed issues" : `Show ${closedRows.length} closed issue${closedRows.length === 1 ? "" : "s"}`}
                </Button>
              </div>
            )}
          </CardContent></Card>
          )}
        </TabsContent>
        <TabsContent value="board">
          <div className="grid gap-3 overflow-x-auto md:grid-cols-3 xl:grid-cols-6">
            {DQ_STAGES.map((stage) => {
              const full = issues.filter((i) => i.stage === stage);
              const lastAt = (i: DQIssue) => i.history[i.history.length - 1]?.at ?? i.opened;
              const capped = stage === "Closed" && !allClosed && full.length > CLOSED_PREVIEW;
              const col = stage === "Closed" ? [...full].sort((a, b) => lastAt(b).localeCompare(lastAt(a))).slice(0, allClosed ? full.length : CLOSED_PREVIEW) : full;
              return (
                <div key={stage} className="min-w-44 rounded-lg border border-border/70 bg-muted/35 p-2">
                  <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{stage}<span className="font-mono">{full.length}</span></div>
                  <div className="space-y-2">
                    {col.map((i) => {
                      const st = slaStatus(i);
                      return (
                        <Card key={i.id} className="cursor-pointer hover:border-primary/30 hover:shadow-md active:shadow-card" onClick={() => setOpen(i.id)}>
                          <CardContent className="space-y-1.5 p-2.5">
                            <div className="flex items-center justify-between gap-1"><span className="whitespace-nowrap font-mono text-xs text-muted-foreground">{i.id}</span><SevBadge s={i.severity} /></div>
                            <button type="button" className="block text-left text-xs font-medium leading-snug hover:underline focus-visible:underline focus-visible:outline-none" onClick={(e) => { e.stopPropagation(); setOpen(i.id); }}>{i.title}</button>
                            <div className="text-xs text-muted-foreground">{cde(i.cdeId)?.name} · {i.report}</div>
                            <div className="flex items-center justify-between">
                              <span className={cn("whitespace-nowrap text-xs", TONE[st.tone])}>{st.label}</span>
                              {i.stage !== "Closed" && <Button size="sm" variant="ghost" className="h-7 px-1.5 text-xs" onClick={(e) => { e.stopPropagation(); doAdvance(i); }}>Advance<ChevronRight className="h-3 w-3" /></Button>}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                    {stage === "Closed" && full.length > CLOSED_PREVIEW && (
                      <Button type="button" size="sm" variant="ghost" className="w-full text-xs" data-testid="board-closed-toggle" onClick={() => setAllClosed((v) => !v)}>
                        {capped ? `Show all ${full.length} closed` : `Show the latest ${CLOSED_PREVIEW}`}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>
      <IssueSheet id={open} onClose={() => { setOpen(null); if (issueP) void navigate({ search: (prev: Record<string, unknown>) => { const { issue: _i, ...rest } = prev; return rest; }, replace: true } as never); }} onAdvance={doAdvance} />
      <LogIssueDialog open={logOpen} onOpenChange={setLogOpen} />
    </div>
  );
}

function IssueSheet({ id, onClose, onAdvance }: { id: string | null; onClose: () => void; onAdvance: (i: DQIssue) => void }) {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const moveBack = useGov((s) => s.moveIssueBack);
  const i = m.dqIssues.find((x) => x.id === id);
  const upd = (fn: (x: DQIssue) => void) => edit((mm) => { const t = mm.dqIssues.find((x) => x.id === id); if (t) fn(t); });
  const c = i && m.cdes.find((x) => x.id === i.cdeId);
  return (
    <Sheet open={!!i} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:w-[460px] sm:max-w-[460px]">
        {i && (
          <>
            <SheetHeader><SheetTitle className="pr-6">{i.title}</SheetTitle><SheetDescription>{i.id} · {c?.name} · {i.report}</SheetDescription></SheetHeader>
            <div className="mt-4 space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2"><SevBadge s={i.severity} /><Badge variant="outline">{i.stage}</Badge><span className={cn("text-xs", TONE[slaStatus(i).tone])}>{slaStatus(i).label}</span>
                <span className="ml-auto flex gap-2">
                  {i.stage !== "Logged" && <Button size="sm" variant="outline" className="h-7" onClick={() => moveBack(i.id)}>{i.stage === "Closed" ? "Reopen" : `Back to ${DQ_STAGES[DQ_STAGES.indexOf(i.stage) - 1]}`}</Button>}
                  {i.stage !== "Closed" && <Button size="sm" className="h-7" onClick={() => onAdvance(i)}>Advance to {DQ_STAGES[DQ_STAGES.indexOf(i.stage) + 1]}</Button>}
                </span></div>
              {i.stage === "Validation" && closeBlocker(i) && <p className="rounded-md border border-warning/50 bg-warning/10 p-2 text-xs">{closeBlocker(i)}</p>}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div><div className="text-muted-foreground">Opened</div>{fmtDay(i.opened)}</div>
                <div><div className="text-muted-foreground">SLA due</div>{fmtDay(i.slaDue)}</div>
                <div><div className="text-muted-foreground">CDE owner</div>{roleLabel(m, c?.ownerRoleId)}</div>
                <div><div className="text-muted-foreground">CDE steward</div>{roleLabel(m, c?.stewardRoleId)}</div>
              </div>
              <div className="space-y-1.5"><Label>Issue owner</Label><RoleSelect m={m} value={i.ownerRoleId} allowNone onChange={(v) => upd((x) => { x.ownerRoleId = v ?? null; })} />
                {!i.ownerRoleId && <div className="text-xs text-muted-foreground">Defaults to the CDE owner: {roleLabel(m, c?.ownerRoleId)}</div>}</div>
              <LinkedRules cdeId={i.cdeId} ruleIds={i.ruleIds} onPrefill={(t) => upd((x) => { x.remediation = t; })} />
              <div className="space-y-1.5"><Label>Root cause</Label>
                <Select value={i.rootCauseKind ?? "unknown"} onValueChange={(v) => upd((x) => { x.rootCauseKind = v as IssueRootCause; })}>
                  <SelectTrigger className="h-9 text-xs" aria-label="Root cause"><SelectValue /></SelectTrigger>
                  <SelectContent>{ISSUE_ROOT_CAUSES.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
                </Select>
                <FieldHelp>The class of cause. Add a short note below if it helps a colleague.</FieldHelp>
                <Textarea key={`rc${i.rootCause}`} defaultValue={i.rootCause} maxLength={400} rows={2} onBlur={(e) => e.target.value !== i.rootCause && upd((x) => { x.rootCause = e.target.value.slice(0, 400); })} /></div>
              <div className="space-y-1.5"><Label>Remediation</Label><FieldHelp>What will be done to fix it. Up to 400 characters.</FieldHelp><Textarea key={`rm${i.remediation}`} defaultValue={i.remediation} maxLength={400} rows={2} onBlur={(e) => e.target.value !== i.remediation && upd((x) => { x.remediation = e.target.value.slice(0, 400); })} /></div>
              <div className="space-y-1.5"><Label>Cost of failure</Label><FieldHelp>A rough monthly estimate while the issue stays open: scrap, returns, late deliveries, rework. It feeds the scorecard and the steering report.</FieldHelp>
                <CostField label={i.title} value={i} onChange={(p) => upd((x) => applyCost(x, p))} /></div>
              <div>
                <Label>History</Label>
                <ol className="mt-2 space-y-1.5 border-l pl-3">
                  {[...i.history].reverse().map((h, k) => <li key={k} className="text-xs"><span className="font-mono text-muted-foreground">{fmtDayTime(h.at)}</span> · <span className="font-medium">{h.stage}</span> — {h.note}</li>)}
                </ol>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function LogIssueDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const m = useModel();
  const addIssue = useGov((s) => s.addIssue);
  const [title, setTitle] = useState("");
  const [cdeId, setCdeId] = useState(m.cdes[0]?.id ?? "");
  const [severity, setSeverity] = useState<Severity>("high");
  const [report, setReport] = useState("");
  const [remediation, setRemediation] = useState(() => suggestedRemediation(m, m.cdes[0]?.id ?? "").text);
  const c = m.cdes.find((x) => x.id === cdeId);
  const suggestion = suggestedRemediation(m, cdeId);
  const submit = () => {
    if (!title.trim() || !c) return;
    const n = Math.max(1000, ...m.dqIssues.map((i) => Number(i.id.replace(/\D/g, "")) || 0)) + 1;
    const now = new Date();
    addIssue({
      id: `DQ-${n}`, title: title.trim(), cdeId, report: report || c.regulatoryReports[0] || "Internal", severity, stage: "Logged",
      ownerRoleId: c.ownerRoleId, opened: now.toISOString(), slaDue: new Date(now.getTime() + SLA_DAYS[severity] * 86400000).toISOString(),
      rootCause: "To be analysed", rootCauseKind: "unknown", remediation: (remediation.trim() || "To be defined").slice(0, 400), ...(suggestion.ruleIds.length ? { ruleIds: suggestion.ruleIds } : {}), history: [{ at: now.toISOString(), stage: "Logged", note: "Logged manually" }],
    });
    toast.success(`DQ-${n} logged`, { description: c.ownerRoleId ? `Assigned to ${roleLabel(m, c.ownerRoleId)}` : "CDE has no owner — issue is unassigned" });
    setTitle(""); setReport(""); setRemediation(suggestedRemediation(m, cdeId).text); onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Log a data quality issue</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label>Title</Label><Input maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Missing delivery dates on supplier orders" /><FieldHelp>A short name, up to 80 characters.</FieldHelp></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Critical data element</Label>
              <Select value={cdeId} onValueChange={(v) => { setCdeId(v); setReport(""); setRemediation(suggestedRemediation(m, v).text); }}>
                <SelectTrigger className="h-9 text-xs" aria-label="Critical data element"><SelectValue /></SelectTrigger>
                <SelectContent>{m.cdes.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Severity</Label>
              <Select value={severity} onValueChange={(v) => setSeverity(v as Severity)}>
                <SelectTrigger className="h-9 text-xs" aria-label="Severity"><SelectValue /></SelectTrigger>
                <SelectContent>{(["critical", "high", "medium", "low"] as const).map((s) => <SelectItem key={s} value={s}>{s} · SLA {SLA_DAYS[s]}d</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5"><Label>Affected report</Label>
            <Select value={report || c?.regulatoryReports[0] || "Internal"} onValueChange={setReport}>
              <SelectTrigger className="h-9 text-xs" aria-label="Affected report"><SelectValue /></SelectTrigger>
              <SelectContent>{(c?.regulatoryReports.length ? c.regulatoryReports : ["Internal"]).map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>Remediation</Label>
            <Textarea value={remediation} onChange={(e) => setRemediation(e.target.value)} rows={3} placeholder="To be defined" />
            <div className="text-xs text-muted-foreground">{suggestion.ruleIds.length ? `Prefilled from ${suggestion.ruleIds.length} DQ rule${suggestion.ruleIds.length > 1 ? "s" : ""} linked to this CDE (breaching rules first).` : "No DQ rule is linked to this CDE — link one in Configure → DQ rules."}</div>
          </div>
          <div className="rounded-md bg-muted p-2 text-xs">Owner (from CDE): <span className={cn("font-medium", !c?.ownerRoleId && "text-destructive")}>{c?.ownerRoleId ? roleLabel(m, c.ownerRoleId) : "No owner — will be unassigned"}</span></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={!title.trim()} onClick={submit}>Log issue</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinkedRules({ cdeId, ruleIds, onPrefill }: { cdeId: string; ruleIds?: string[] | undefined; onPrefill: (text: string) => void }) {
  const m = useModel();
  const rules = rulesForCde(m, cdeId);
  if (!rules.length) return <div className="rounded-md border border-dashed p-2 text-xs text-muted-foreground">No DQ rule is linked to this CDE.</div>;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between"><Label>Linked DQ rules</Label>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onPrefill(suggestedRemediation(m, cdeId).text)}>Prefill remediation</Button></div>
      {rules.map((r) => {
        const l = r.links.find((x) => x.cdeId === cdeId)!;
        const tol = l.tolerance;
        const pass = effectivePassRate(m, r);
        const st = bandStatus(pass, linkBands(r, l));
        return (
          <div key={r.id} className="flex items-center gap-2 rounded border px-2 py-1 text-xs">
            <span className={cn("h-2 w-2 rounded-full", st === "green" ? "bg-success" : st === "amber" ? "bg-warning" : "bg-destructive")} title={st === "green" ? "Acceptable or better" : st === "amber" ? "Below acceptable" : "Below minimum"} />
            <span className="flex-1">{r.name} <span className="text-muted-foreground">· {r.dimension}</span>{ruleIds?.includes(r.id) && <Badge variant="secondary" className="ml-1 px-1 py-0 text-[9px]">linked</Badge>}</span>
            <span className="font-mono" title="Result / minimum for this CDE">{pass}% / {tol}%</span>
          </div>
        );
      })}
    </div>
  );
}

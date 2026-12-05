import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Wand2, X } from "lucide-react";
import { PageHeader, SevBadge, WeaknessRow } from "@/components/gov/ui";
import { Badge } from "@/components/ui/badge";
import type { Weakness } from "@/domain/types";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { PhoneCollapse } from "@/components/gov/PhoneCollapse";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { findWeaknesses, healthScore, SEV_ORDER } from "@/domain/engine/validation";
import { healthReadiness } from "@/domain/engine/health-readiness";
import { findingsForOwner, ownerFromParam, ownerOfFinding, ownerParam } from "@/domain/engine/owner-focus";
import { groupFindings, groupFixes, namesLine, type ReviewItem } from "@/domain/engine/review-groups";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { SCENARIOS } from "@/domain/scenarios";
import type { Severity } from "@/domain/types";
import { toast } from "sonner";

export const Route = createFileRoute("/validate")({
  head: () => ({ meta: [
    { title: "Review · Governance OS" },
    { name: "description", content: "Review the governance model: weaknesses, health score and fixes." },
    { property: "og:title", content: "Review · Governance OS" },
    { property: "og:description", content: "Review the governance model: weaknesses, health score and fixes." },
  ] }),
  validateSearch: (s: Record<string, unknown>): { owner?: string } => (typeof s["owner"] === "string" && s["owner"] ? { owner: s["owner"] } : {}),
  component: Validate,
});

const SEV_COLOR: Record<Severity, string> = { critical: "var(--destructive)", high: "oklch(0.68 0.17 45)", medium: "var(--chart-2)", low: "var(--muted-foreground)" };

function Validate() {
  const m = useModel();
  const applyAllFixes = useGov((s) => s.applyAllFixes);
  const ws = useMemo(() => findWeaknesses(m), [m]);
  const health = healthScore(ws);
  const ready = healthReadiness(m);
  const [cat, setCat] = useState<string | null>(null);
  const cats = [...new Set(ws.map((w) => w.category))];
  const chart = cats.map((c) => ({ category: c, ...Object.fromEntries(SEV_ORDER.map((s) => [s, ws.filter((w) => w.category === c && w.severity === s).length])) }));
  const { owner: ownerP } = Route.useSearch();
  const navigate = Route.useNavigate();
  const ownerId = ownerP !== undefined ? ownerFromParam(ownerP) : undefined;
  const ownerName = ownerId === undefined ? "" : ownerId === null ? "No owner" : m.roles.find((r) => r.id === ownerId)?.name ?? ownerId;
  const byOwner = ownerId === undefined ? ws : findingsForOwner(m, ownerId, ws);
  // Arriving from an owner link: show the filtered list, not the model-wide score and chart above it.
  useEffect(() => {
    if (ownerP === undefined) return;
    const t = window.setTimeout(() => document.getElementById("findings")?.scrollIntoView({ block: "start" }), 50);
    return () => window.clearTimeout(t);
  }, [ownerP]);
  const shown = cat ? byOwner.filter((w) => w.category === cat) : byOwner;
  // Filter chips: with an owner filter, only the categories that owner has (plus the one picked).
  const chipCats = ownerId === undefined ? cats : cats.filter((c) => c === cat || byOwner.some((w) => w.category === c));
  const ownerOf = (w: Weakness) => {
    const o = ownerOfFinding(m, w);
    if (o === undefined) return undefined;
    return { param: ownerParam(o), name: o === null ? "No owner" : m.roles.find((r) => r.id === o)?.name ?? o };
  };
  const fixable = ws.filter((w) => w.autoFix);
  const lastPerSc = SCENARIOS.map((s) => ({ s, r: [...m.runs].reverse().find((r) => r.scenarioId === s.id) }));

  const applyAll = () => {
    const before = ws.length;
    applyAllFixes();
    const after = findWeaknesses(useGov.getState().model).length;
    const n = Math.max(0, before - after);
    toast.success(`${n} weakness${n === 1 ? "" : "es"} fixed`, { description: "Remaining weaknesses need a design decision." });
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Review" desc="Automatic checks on owners, workflows, critical data, lineage, quality rules and AI data. Each weakness says why it matters and how to fix it."
        actions={fixable.length > 0 && <Button onClick={applyAll}><Wand2 className="h-4 w-4" />Apply all simple fixes ({fixable.length})</Button>} />

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card>
          <CardContent className="flex flex-col items-center p-5">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Model health score</div>
            <div className="relative my-3 h-32 w-32">
              <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--muted)" strokeWidth="3" />
                {ready.scored && <circle cx="18" cy="18" r="15.9" fill="none" stroke={health >= 75 ? "var(--success)" : health >= 50 ? "var(--warning)" : "var(--destructive)"} strokeWidth="3" strokeDasharray={`${health} 100`} strokeLinecap="round" />}
              </svg>
              <div className="absolute inset-0 flex items-center justify-center font-mono text-3xl font-semibold">{ready.scored ? health : "—"}</div>
            </div>
            {!ready.scored && <p data-testid="health-not-scored" className="mb-3 text-center text-xs text-muted-foreground">{ready.note}</p>}
            <div className="grid w-full grid-cols-2 gap-1.5 text-xs">
              {SEV_ORDER.map((s) => <div key={s} className="flex items-center justify-between rounded border px-2 py-1"><SevBadge s={s} /><span className="font-mono">{ws.filter((w) => w.severity === s).length}</span></div>)}
            </div>
          </CardContent>
        </Card>
        <PhoneCollapse id="by-category" label="Weaknesses by category" summary={`${ws.length} findings across ${chart.length} categories`}>
        <Card>
          <CardHeader className="pb-0"><CardTitle>Weaknesses by category — click a bar to filter</CardTitle></CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} onClick={(e) => { const c = (e as { activeLabel?: string } | null)?.activeLabel; if (c) setCat(cat === c ? null : c); }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip cursor={{ fill: "var(--muted)" }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {SEV_ORDER.map((s) => <Bar key={s} dataKey={s} stackId="a" fill={SEV_COLOR[s]} className="cursor-pointer" />)}
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        </PhoneCollapse>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card id="findings" className="scroll-mt-20">
          <CardHeader className="flex flex-row flex-wrap items-center gap-1.5 pb-2">
            <CardTitle className="mr-2 text-sm">Weaknesses ({shown.length})</CardTitle>
            {ownerId !== undefined && (
              <button type="button" data-testid="owner-filter" onClick={() => void navigate({ search: {}, replace: true })} aria-label={`Clear the owner filter: ${ownerName}`}
                className="mr-1 inline-flex items-center gap-1 rounded-full border border-primary bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary hover:bg-primary/20">
                Owner: {ownerName} <X className="h-3 w-3" />
              </button>
            )}
            <div className="-mx-1 flex w-full gap-1.5 overflow-x-auto p-1 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:p-0 [&>button]:shrink-0">
              <FilterChip active={cat === null} onClick={() => setCat(null)}>All</FilterChip>
              {chipCats.map((c) => <FilterChip key={c} active={cat === c} onClick={() => setCat(cat === c ? null : c)}>{c}</FilterChip>)}
            </div>
          </CardHeader>
          <CardContent>
            {shown.length === 0 ? <p className="text-sm text-muted-foreground">{ownerId !== undefined ? `No open findings point at ${ownerName}.` : "No weaknesses. The model passes all checks."}</p>
              : SEV_ORDER.map((s) => {
                const list = shown.filter((w) => w.severity === s);
                if (!list.length) return null;
                return <SeverityGroup key={`${s}-${cat ?? "all"}-${ownerP ?? ""}`} severity={s} list={list} ownerOf={ownerOf} />;
              })}
          </CardContent>
        </Card>
        <PhoneCollapse id="coverage" label="Stress-test coverage" summary={`${lastPerSc.filter((x) => x.r).length} of ${lastPerSc.length} scenarios run`}>
        <Card className="self-start">
          <CardHeader className="pb-2"><CardTitle>Stress-test coverage</CardTitle></CardHeader>
          <CardContent className="space-y-1.5">
            {lastPerSc.map(({ s, r }) => (
              <div key={s.id} className="flex items-center gap-2 text-sm">
                <Badge variant="outline" className="font-mono">{s.code}</Badge>
                <span className="min-w-0 flex-1 truncate text-xs">{s.title}</span>
                {r ? <span className={cn("font-mono text-xs font-semibold", r.result.score >= 70 ? "text-success" : r.result.score >= 45 ? "text-warning-foreground" : "text-destructive")}>{r.result.score}{r.modelVersion !== m.version && <span className="ml-1 font-normal text-muted-foreground">(v{r.modelVersion})</span>}</span> : <span className="text-xs text-muted-foreground">not run</span>}
              </div>
            ))}
            <p className="pt-1 text-[11px] text-muted-foreground">Scores marked with an older model version are stale — run the stress-test again after applying fixes.</p>
          </CardContent>
        </Card>
        </PhoneCollapse>
      </div>
    </div>
  );
}

/** Rows shown per severity before "Show all"; keeps the page scannable. */
const REVIEW_GROUP_PREVIEW = 5;
/** On a phone each severity shows fewer rows first, so the page is not a wall of findings. */
const REVIEW_GROUP_PREVIEW_PHONE = 3;

function SeverityGroup({ severity, list, ownerOf }: { severity: Severity; list: Weakness[]; ownerOf: (w: Weakness) => { param: string; name: string } | undefined }) {
  const [open, setOpen] = useState(false);
  const items = useMemo(() => groupFindings(list), [list]);
  const mobile = useIsMobile();
  const preview = mobile ? REVIEW_GROUP_PREVIEW_PHONE : REVIEW_GROUP_PREVIEW;
  const visible = open ? items : items.slice(0, preview);
  const hidden = items.length - visible.length;
  return (
    <div className="mb-3">
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{severity} ({list.length})</div>
      {visible.map((it) => it.kind === "one" ? <WeaknessRow key={it.w.id} w={it.w} owner={ownerOf(it.w)} compact /> : <FindingGroup key={it.key} g={it} ownerOf={ownerOf} />)}
      {(hidden > 0 || open) && items.length > preview && (
        <Button type="button" variant="link" size="sm" className="h-auto px-0" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? "Show fewer" : `Show all ${list.length} ${severity}`}
        </Button>
      )}
    </div>
  );
}

/** Rows shown inside an opened group before "Show more". */
const GROUP_PAGE = 20;

/** Many findings with the same pattern, shown as one row that opens into the individual findings. */
function FindingGroup({ g, ownerOf }: { g: Extract<ReviewItem, { kind: "group" }>; ownerOf: (w: Weakness) => { param: string; name: string } | undefined }) {
  const [shown, setShown] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const applyFixesAction = useGov((s) => s.applyFixes);
  const fixes = useMemo(() => groupFixes(g.items), [g.items]);
  const first = g.items[0]!;
  return (
    <div className="border-b py-2.5 last:border-0" data-testid="finding-group">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
        <SevBadge s={first.severity} />
        <div className="order-3 w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
          <div className="text-sm font-medium">{g.title} <Badge variant="secondary" className="ml-1 align-middle font-mono">×{g.items.length}</Badge></div>
          <div className="text-xs text-muted-foreground">{namesLine(g.names)}.</div>
          <div className="text-xs"><span className="text-muted-foreground">Fix:</span> {first.fix}</div>
          <details className="text-xs print:hidden"><summary className="w-fit cursor-pointer list-none text-muted-foreground underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden">Why it matters</summary><div className="italic text-muted-foreground">Impact: {first.impact}</div></details>
          <div className="hidden text-xs italic text-muted-foreground print:block">Impact: {first.impact}</div>
        </div>
        <div className="order-2 ml-auto flex gap-1.5 sm:order-none sm:ml-0 print:hidden">
          <Button type="button" size="sm" variant="ghost" className="h-9 text-xs sm:h-7" aria-expanded={shown > 0} data-testid="finding-group-toggle"
            onClick={() => setShown((n) => (n > 0 ? 0 : GROUP_PAGE))}>{shown > 0 ? "Hide" : `Show the ${g.items.length}`}</Button>
          {fixes && <Button type="button" size="sm" variant="outline" className="h-9 text-xs sm:h-7" data-testid="finding-group-fix-all" onClick={() => setConfirm(true)}>Apply fix to all {g.items.length}</Button>}
        </div>
      </div>
      {fixes && (
        <AlertDialog open={confirm} onOpenChange={setConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Apply this fix to all {g.items.length}?</AlertDialogTitle>
              <AlertDialogDescription>
                {first.fix} This applies the suggested fix to each of the {g.items.length} findings ({namesLine(g.names)}) as one change. Check the result on the page it links to; the version history keeps the model as it was.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction data-testid="finding-group-fix-confirm" onClick={() => { applyFixesAction(fixes); toast.success(`Fix applied to ${g.items.length} findings`); }}>Apply to all {g.items.length}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {shown > 0 && (
        <div className="ml-3 mt-1 border-l pl-3">
          {g.items.slice(0, shown).map((w) => <WeaknessRow key={w.id} w={w} owner={ownerOf(w)} compact />)}
          {shown < g.items.length && <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => setShown((n) => n + GROUP_PAGE * 5)}>Show {Math.min(GROUP_PAGE * 5, g.items.length - shown)} more</Button>}
        </div>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cn("rounded-full border px-3 py-2 text-xs font-semibold transition-colors sm:px-2.5 sm:py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "border-transparent bg-primary text-primary-foreground" : "hover:bg-muted")}>
      {children}
    </button>
  );
}

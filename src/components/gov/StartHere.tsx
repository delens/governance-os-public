import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Check, Circle, FlaskConical, Lock, PlayCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CURRENCIES, type Currency } from "@/domain/types";
import { hasCostEstimates } from "@/domain/engine/cost";
import { PHASES } from "@/domain/guide";
import { createBlankModel } from "@/domain/engine/from-answers";
import { computeJourney } from "@/domain/engine/journey";
import { companyLabel, officeLabel } from "@/domain/engine/helpers";
import { UnsavedWarning } from "./SavedIndicator";
import { applyStarterLandscape, starterLandscapeGaps } from "@/domain/engine/starter-landscape";
import { CommitInput } from "./ui";
import { createSeed } from "@/domain/seed";
import { useAuth } from "@/lib/cloud/session";
import { canUse, featureForPath, showProUi } from "@/lib/cloud/plans";
import { cn } from "@/lib/utils";
import { useGov, useIsOwn, useModel } from "@/store/model";
import { openTour } from "./tour-events";
import { PendingDiagnosticCard } from "./PendingDiagnostic";
import { useVisited } from "@/hooks/use-visited";

/** Demo company or the person's own model: two clearly separate choices, current one marked. */
export function ModeChooser({ compact = false }: { compact?: boolean } = {}) {
  const own = useIsOwn();
  const startOwn = useGov((s) => s.startOwn);
  const resetDemo = useGov((s) => s.resetDemo);
  const importModel = useGov((s) => s.importModel);
  const { user, createAndOpen } = useAuth();
  const [pending, setPending] = useState<"own" | "demo" | "example" | null>(null);

  const go = async (kind: "own" | "demo" | "example") => {
    try {
      if (kind === "example") {
        // Loaded on demand so the example builder stays out of the first bundle.
        const { NORDVIK } = await import("@/domain/examples/nordvik");
        const { buildNordvikExample } = await import("@/domain/examples/nordvik-trace");
        const example = buildNordvikExample(createBlankModel());
        if (user) await createAndOpen(`${NORDVIK.orgName} example`, example);
        else importModel(example);
        toast.success("Completed example loaded", { description: `${NORDVIK.orgName}: every section filled, every mission item delivered and all but two reviewed (two wait in the review queue so you can see how approval works). Edit anything; it is your copy.` });
      } else if (user) {
        await createAndOpen(kind === "own" ? "My company" : "Halvard demo", kind === "own" ? createBlankModel() : createSeed());
        toast.success(kind === "own" ? "Empty workspace ready" : "Demo workspace ready");
      } else if (kind === "own") {
        startOwn();
        toast.success("Your own model is ready", { description: "It is saved in this browser. Sign in to keep it safe." });
      } else {
        resetDemo();
        toast.success("Demo company loaded");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not switch");
    } finally {
      setPending(null);
    }
  };

  const [editingNames, setEditingNames] = useState(false);
  const [switching, setSwitching] = useState(false);
  const m = useModel();
  const showNames = editingNames || (own && !m.orgName);
  // The finished example is loaded as your own copy but keeps its mark, so its tile shows "Open now".
  const current: Choice = m.example ? "example" : own ? "own" : "demo";

  return (
    <>
      <div className="space-y-2">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5 gap-y-3 rounded-xl border bg-card px-4 py-3.5 text-sm shadow-card sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
          {own ? <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> : <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
          <span className="min-w-0 break-words leading-relaxed">
            Working on <span className="font-semibold">{companyLabel(m)}</span>
            <span className="text-muted-foreground"> · {own ? "your own model" : "demo company, made up and pre-filled with typical gaps"} · {officeLabel(m)}</span>
          </span>
          <span className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:shrink-0">
            {compact
              ? <Button size="sm" variant="ghost" className="h-10 px-2 text-xs sm:h-8" aria-expanded={switching} onClick={() => setSwitching((v) => !v)}>Switch model</Button>
              : <Button size="sm" variant="ghost" className="h-10 px-2 text-xs sm:h-8" onClick={() => setEditingNames((v) => !v)}>{showNames && !(own && !m.orgName) ? "Done" : "Edit names"}</Button>}
          </span>
        </div>
        {(!compact || switching) && <StartChoices current={current} onPick={setPending} />}
        {showNames && <CompanyDetails />}
      </div>
      <AlertDialog open={pending !== null} onOpenChange={(v) => { if (!v) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending === "own" ? "Start an empty model?" : pending === "example" ? "Load the fully completed example?" : "Switch to the demo company?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {pending === "example" ? "Nordvik Components, a made-up manufacturer and distributor, with every section filled in: named owners, rules with levels, controls, measures and every mission item delivered and all but two reviewed (two wait in the review queue so you can see how approval works). " : ""}
              {user
                ? "This creates a new workspace. Your other workspaces stay as they are."
                : pending === "example"
                  ? "It replaces what is in this browser now."
                  : pending === "own"
                  ? "This replaces what is in this browser now, including any demo edits, with an empty model."
                  : "This replaces what is in this browser now with the Halvard Group demo."}
            </AlertDialogDescription>
            {!user && <UnsavedWarning model={m} canExport />}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (pending) void go(pending); }}>Continue</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

type Choice = "demo" | "example" | "own";

/**
 * The three ways in, side by side and equal: the messy demo, the finished example, and your own company
 * (the 3-minute check, or an empty model). The one open now is marked instead of offered again.
 */
export function StartChoices({ current, onPick }: { current: Choice; onPick: (c: Choice) => void }) {
  const tile = "flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3.5 py-3 text-sm shadow-card transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-raised motion-reduce:transform-none sm:flex-col sm:flex-nowrap sm:items-stretch sm:justify-start sm:p-4";
  const here = <span className="inline-flex h-8 items-center gap-1 text-xs font-medium text-success"><Check className="h-3.5 w-3.5" />Open now</span>;
  return (
    <ul aria-label="Three ways to start" data-testid="start-choices" className="grid gap-2 sm:grid-cols-3">
      <li className={cn(tile, current === "demo" && "border-primary/50 bg-primary/[0.035]")}>
        <span className="flex items-center gap-2 font-semibold"><FlaskConical className="h-4 w-4 text-primary" />Messy demo</span>
        <span className="hidden flex-1 text-xs leading-relaxed text-muted-foreground sm:block">Halvard Group, a made-up manufacturer with the gaps most companies have. Find and fix them.</span>
        {current === "demo" ? here : <Button size="sm" variant="outline" className="h-10 self-start text-xs sm:h-8" onClick={() => onPick("demo")}>Load the demo</Button>}
      </li>
      <li className={cn(tile, current === "example" && "border-primary/50 bg-primary/[0.035]")}>
        <span className="flex items-center gap-2 font-semibold"><Check className="h-4 w-4 text-primary" />Finished example</span>
        <span className="hidden flex-1 text-xs leading-relaxed text-muted-foreground sm:block">Nordvik Components with every section filled in, to see what done looks like.</span>
        {current === "example" ? here : <Button size="sm" variant="outline" className="h-10 self-start text-xs sm:h-8" onClick={() => onPick("example")}>Load a fully completed example</Button>}
      </li>
      <li className={cn(tile, current === "own" && "border-primary/50 bg-primary/[0.035]")}>
        <span className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-primary" />Your company</span>
        <span className="hidden flex-1 text-xs leading-relaxed text-muted-foreground sm:block">Answer the 3-minute check for a starting plan, or start from an empty model.</span>
        <span className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="outline" className="h-10 text-xs sm:h-8"><Link to="/try">Take the 3-minute check</Link></Button>
          {current === "own" ? here : <Button size="sm" variant="ghost" className="h-10 px-2 text-xs sm:h-8" onClick={() => onPick("own")}>Start an empty model</Button>}
        </span>
      </li>
    </ul>
  );
}

/** Company and data office names used on every page, document and file name. */
export function CompanyDetails() {
  const m = useModel();
  const own = m.kind === "own";
  const edit = useGov((s) => s.edit);
  const set = (key: "orgName" | "officeName", v: string) => edit((d) => { const t = v.trim(); if (t) d[key] = t.slice(0, 80); else delete d[key]; });
  return (
    <Card className="shadow-none">
      <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="font-medium">Company name</span>
          <CommitInput value={m.orgName ?? ""} placeholder={companyLabel(m)} onCommit={(v) => set("orgName", v)} />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium">Team that runs data governance</span>
          <CommitInput value={m.officeName ?? ""} placeholder={officeLabel(m)} onCommit={(v) => set("officeName", v)} />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium">Currency for cost estimates</span>
          <Select value={own ? m.currency ?? "EUR" : "EUR"} disabled={!own} onValueChange={(v) => {
            if (hasCostEstimates(m) && v !== (m.currency ?? "EUR")) toast.warning("Amounts are not converted", { description: `The cost figures already typed keep their numbers and now read as ${v}. Retype them if they were in another currency.` });
            edit((d) => { d.currency = v as Currency; });
          }}>
            <SelectTrigger className="h-9" aria-label="Currency for cost estimates"><SelectValue /></SelectTrigger>
            <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
          </Select>
        </label>
        <p className="self-end text-xs text-muted-foreground" data-testid="currency-help">Names are used in the blueprint, roadmap, policies and file names. {own ? "Cost figures are typed in this currency and never converted: choose it before entering amounts." : "The demo's cost figures were entered in euros, so the demo stays in euros."}</p>
      </CardContent>
    </Card>
  );
}

export interface Gap { to: string; label: string; why: string }

/** Everything above the fold: the workspace bar and one card saying what to do next. */
export function StartHereTop({ gap, fresh = false }: { gap?: Gap | null; fresh?: boolean }) {
  const m = useModel();
  const own = useIsOwn();
  const visited = useVisited();
  const j = computeJourney(m, visited);
  const { plan } = useAuth();
  const allowed = (to: string) => { const f = featureForPath(to); return f === null || canUse(plan, f); };
  // Never send someone to a page their plan does not include: skip to the next step they can open.
  const next = j.next && allowed(j.next.to) ? j.next : j.steps.find((s) => !s.done && allowed(s.to)) ?? null;
  const lockedAhead = !next && j.steps.some((s) => !s.done);

  return (
    <section aria-label="Start here" className="space-y-3">
      <PendingDiagnosticCard />
      {/* On the demo the biggest gap and the figures lead; the three ways in wait behind "Switch model" (review C U3). */}
      <ModeChooser compact={fresh || (!own && !m.example)} />
      <FirstSteps />
      {gap ? (
        <Card variant="highlighted" className="border-l-4 border-l-primary">
          <CardContent className="grid items-center gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-5">
            <div className="min-w-0 max-w-2xl">
              <div className="text-xs font-semibold text-primary">Biggest gap to close</div>
              <div className="mt-2 text-lg font-semibold leading-snug">{gap.label}</div>
              <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{gap.why}</div>
              {next && <div className="mt-3 text-xs leading-relaxed text-muted-foreground">Next on your checklist: <Link to={next.to} className="font-medium text-foreground underline-offset-2 hover:underline">{next.title}</Link></div>}
            </div>
            <Button asChild size="lg" className="h-11 w-full sm:w-auto"><Link to={gap.to}>Close this gap <ArrowRight className="h-4 w-4" /></Link></Button>
          </CardContent>
        </Card>
      ) : next ? (
        <Card variant="highlighted" className="border-l-4 border-l-primary">
          <CardContent className="grid items-center gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-5">
            <div className="min-w-0 max-w-2xl">
              <div className="text-xs font-semibold text-primary">Your next step</div>
              <div className="mt-2 text-lg font-semibold leading-snug">{next.title}</div>
              <div className="mt-1 text-sm leading-relaxed text-muted-foreground">You get: {next.makes}. {next.status}.</div>
              {next.id === "data" && <div className="mt-2 text-sm">Already keep them in Excel? <Link to="/import" data-testid="start-import-link" className="font-medium text-primary underline-offset-2 hover:underline">Import from a spreadsheet →</Link></div>}
            </div>
            <Button asChild size="lg" className="h-auto min-h-11 whitespace-normal px-4"><Link to={next.to}>{next.cta} <ArrowRight className="h-4 w-4" /></Link></Button>
          </CardContent>
        </Card>
      ) : null}
      {!gap && lockedAhead && showProUi() && (
        <Card className="shadow-none">
          <CardContent className="flex flex-wrap items-center gap-2 p-4 text-sm">
            <Lock className="h-4 w-4 text-muted-foreground" />
            <span>The next steps (design, stress-test, roadmap) are part of Pro. You can try all of them on the demo company without an account.</span>
          </CardContent>
        </Card>
      )}
      {!gap && !next && !lockedAhead && (
        <Card className="border-success/40 bg-success/10 shadow-none">
          <CardContent className="p-4 text-sm"><span className="font-semibold">All six steps done.</span> Keep improving: open Review to see what is still weak.</CardContent>
        </Card>
      )}
    </section>
  );
}

/** Your own model, just started (from the 3-minute check or empty): the first two things to put in, in plain steps. No AI. */
export function FirstSteps() {
  const m = useModel();
  const own = useIsOwn();
  const edit = useGov((s) => s.edit);
  if (!own || m.example) return null;
  const systems = (m.systems ?? []).length;
  const named = m.roles.filter((r) => r.holder).length;
  if (systems >= 3 && named >= 3) return null;
  const gaps = starterLandscapeGaps(m);
  type StepLink = { to: string; label: string; search?: Record<string, string> };
  const steps: { id: string; done: boolean; title: string; body: string; links: StepLink[] }[] = [
    { id: "systems", done: systems >= 3, title: "Add your 3 main systems", body: "Usually the ERP, the CRM and wherever the reports are built. Already keep a list in Excel? Import it instead.", links: [{ to: "/catalog", label: "Add systems" }, { to: "/import", label: "Import a CSV" }] },
    { id: "roles", done: named >= 3, title: "Put names in the starter roles", body: "The data owner, steward and custodian seats are ready. Type the person who holds each; nobody needs an account.", links: [{ to: "/design", label: "Name the roles", search: { tab: "roles" } }] },
  ];
  return (
    <Card data-testid="first-steps" className="shadow-none">
      <CardContent className="p-4 sm:p-5">
        <div className="text-xs font-semibold text-primary">Your first two steps</div>
        <ol className="mt-2 space-y-3 text-sm">
          {steps.map((st, i) => (
            <li key={st.id} data-testid={`first-step-${st.id}`} data-done={st.done} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5">
              {st.done ? <Check className="mt-0.5 h-4 w-4 text-success" aria-label="Done" /> : <span className="mt-0.5 flex h-4 w-4 items-center justify-center rounded-full border text-xs font-semibold" aria-hidden>{i + 1}</span>}
              <div className="min-w-0">
                <div className={cn("font-medium", st.done && "text-muted-foreground line-through")}>{st.title}</div>
                {!st.done && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{st.body}</p>}
                {!st.done && <div className="mt-1.5 flex flex-wrap gap-2">{st.links.map((l, k) => <Button key={l.to} asChild size="sm" variant={k === 0 ? "default" : "outline"} className="h-10 sm:h-8"><Link to={l.to} {...(l.search ? { search: l.search as never } : {})}>{l.label}</Link></Button>)}</div>}
                {!st.done && st.id === "systems" && gaps.systems.length + gaps.master.length > 0 && (
                  <div className="mt-2 rounded-md border bg-muted/30 p-2.5 text-xs" data-testid="starter-landscape">
                    <p className="text-muted-foreground">Or start from the usual: {gaps.systems.join(", ")}{gaps.master.length ? ` and master data for ${gaps.master.join(", ")}` : ""}, as placeholders you rename, fill in or delete.</p>
                    <Button size="sm" variant="outline" className="mt-1.5 h-10 sm:h-8" data-testid="starter-landscape-add" onClick={() => { edit((x) => { applyStarterLandscape(x); }); toast.success("Placeholders added", { description: "Rename them, name an owner for each, and delete what you do not use." }); }}>Add these placeholders</Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

/** The three phases as one compact strip. Each links to the first step still to do in that phase. */
function PathStrip({ j, fresh, allowed }: { j: ReturnType<typeof computeJourney>; fresh: boolean; allowed: (to: string) => boolean }) {
  return (
    <ol aria-label="The three steps" className="grid gap-2 sm:grid-cols-3" data-testid="path-strip">
      {PHASES.map((p) => {
        const steps = j.steps.filter((s) => s.phase === p.id);
        const done = steps.filter((s) => s.done).length;
        const target = steps.find((s) => !s.done && allowed(s.to)) ?? steps[0];
        const body = (
          <>
            <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold", fresh && p.n !== 1 ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground")}>{p.n}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{p.title}</span>
              <span className="block text-xs text-muted-foreground">{p.verb}</span>
            </span>
            {!fresh && <span className="font-mono text-xs text-muted-foreground">{done}/{steps.length}</span>}
          </>
        );
        const cls = "flex items-center gap-2.5 rounded-xl border bg-card px-3.5 py-3 shadow-xs";
        return (
          <li key={p.id}>
            {fresh || !target ? <div className={cn(cls, fresh && p.n !== 1 && "opacity-70")}>{body}</div>
              : <Link to={target.to} className={cn(cls, "transition-[border-color,background-color,box-shadow] hover:border-primary/40 hover:bg-muted hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}>{body}</Link>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * What to do, in order: the three phases as one strip, and the six-step checklist behind a toggle.
 * `fresh` is a brand-new own model with no diagnostic yet: only the three steps and the spreadsheet link show.
 */
export function StartHereBottom({ fresh = false }: { fresh?: boolean } = {}) {
  const m = useModel();
  const visited = useVisited();
  const j = computeJourney(m, visited);
  const { plan } = useAuth();
  const [open, setOpen] = useState(false);
  const allowed = (to: string) => { const f = featureForPath(to); return f === null || canUse(plan, f); };
  const next = j.next && allowed(j.next.to) ? j.next : j.steps.find((s) => !s.done && allowed(s.to)) ?? null;

  if (fresh) {
    return (
      <section aria-label="The three steps" className="space-y-3">
        <PathStrip j={j} fresh allowed={allowed} />
        <p className="text-sm text-muted-foreground">Already in Excel? <Link to="/import" data-testid="start-import-link" className="font-medium text-primary underline-offset-2 hover:underline">Import from a spreadsheet →</Link></p>
      </section>
    );
  }

  return (
    <section aria-label="Your checklist" className="space-y-3">
      <PathStrip j={j} fresh={false} allowed={allowed} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" aria-expanded={open} aria-controls="checklist-card" data-testid="checklist-toggle" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide the checklist" : `Show the checklist (${j.doneCount} of ${j.steps.length} done)`}
        </Button>
        <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs" onClick={openTour}><PlayCircle className="h-3.5 w-3.5" />Take the tour</Button>
      </div>
      {open && (
      <Card id="checklist-card" variant="plain" className="content-enter">
        <CardContent className="space-y-3 p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="text-sm font-semibold">Your checklist</div>
            <span className="text-xs text-muted-foreground">{j.doneCount} of {j.steps.length} done</span>
          </div>
          <Progress value={j.percent} className="h-2" aria-label="Checklist progress" />
          <ol className="grid gap-1.5 md:grid-cols-2">
            {j.steps.map((s, idx) => (
              <li key={s.id} className="flex flex-col">
                <Link to={s.to} className={cn("flex flex-1 items-start gap-2.5 rounded-md border p-3 transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", s.id === next?.id && "border-primary/50 bg-primary/5")}>
                  {s.done ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 text-sm font-medium">{idx + 1}. {s.title}{!allowed(s.to) && <span className="ml-1 flex items-center gap-0.5 rounded bg-muted px-1 text-xs font-medium text-muted-foreground"><Lock className="h-2.5 w-2.5" />Pro</span>}</span>
                    <span className="block text-xs text-muted-foreground">{s.status}</span>
                  </span>
                </Link>
                {s.id === "data" && !s.done && <Link to="/import" data-testid="checklist-import-link" className="mt-1 block px-3 text-xs font-medium text-primary underline-offset-2 hover:underline">Already in Excel? Import them from a spreadsheet →</Link>}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
      )}
    </section>
  );
}

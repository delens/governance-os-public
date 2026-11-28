import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Check, Circle, FlaskConical, Lock, PlayCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PHASES, VALUE_LINE } from "@/domain/guide";
import { createBlankModel } from "@/domain/engine/from-answers";
import { computeJourney } from "@/domain/engine/journey";
import { companyLabel, officeLabel } from "@/domain/engine/helpers";
import { CommitInput } from "./ui";
import { createSeed } from "@/domain/seed";
import { useAuth } from "@/lib/cloud/session";
import { canUse, featureForPath } from "@/lib/cloud/plans";
import { cn } from "@/lib/utils";
import { useGov, useIsOwn, useModel } from "@/store/model";
import { openTour } from "./tour-events";
import { PendingDiagnosticCard } from "./PendingDiagnostic";
import { useVisited } from "@/hooks/use-visited";

/** Demo company or the person's own model: two clearly separate choices, current one marked. */
export function ModeChooser() {
  const own = useIsOwn();
  const startOwn = useGov((s) => s.startOwn);
  const resetDemo = useGov((s) => s.resetDemo);
  const { user, createAndOpen } = useAuth();
  const [pending, setPending] = useState<"own" | "demo" | null>(null);

  const go = async (kind: "own" | "demo") => {
    try {
      if (user) {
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

  const options = [
    { id: "demo" as const, active: !own, icon: FlaskConical, title: "Try the demo company", body: "Halvard Group is a made-up manufacturer and distributor, pre-filled with typical gaps. Best for a first look.", cta: "Load the demo" },
    { id: "own" as const, active: own, icon: Sparkles, title: "Start my own", body: "An empty model for your company. Answer the diagnostic first, then fill in the rest as you go.", cta: "Start my own" },
  ];

  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        {options.map((o) => (
          <Card key={o.id} className={cn("shadow-none", o.active && "border-primary ring-1 ring-primary")}>
            <CardContent className="flex h-full flex-col gap-2 p-4">
              <div className="flex items-center gap-2">
                <o.icon className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold">{o.title}</span>
                {o.active && <span className="ml-auto rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-primary-foreground">You are here</span>}
              </div>
              <p className="flex-1 text-sm text-muted-foreground">{o.body}</p>
              {!o.active && <Button variant="outline" size="sm" className="self-start" onClick={() => setPending(o.id)}>{o.cta}</Button>}
            </CardContent>
          </Card>
        ))}
      </div>
      <AlertDialog open={pending !== null} onOpenChange={(v) => { if (!v) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending === "own" ? "Start an empty model?" : "Switch to the demo company?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {user
                ? "This creates a new workspace. Your other workspaces stay as they are."
                : pending === "own"
                  ? "This replaces what is in this browser now, including any demo edits, with an empty model."
                  : "This replaces what is in this browser now with the Halvard Group demo."}
            </AlertDialogDescription>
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

/** Company and data office names used on every page, document and file name. */
export function CompanyDetails() {
  const m = useModel();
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
        <p className="text-xs text-muted-foreground sm:col-span-2">Used in the blueprint, roadmap, policies and file names.</p>
      </CardContent>
    </Card>
  );
}

/** What the app is, the three steps, a checklist with progress, and the next recommended step. */
export function StartHere() {
  const m = useModel();
  const own = useIsOwn();
  const [editingNames, setEditingNames] = useState(false);
  const visited = useVisited();
  const j = computeJourney(m, visited);
  const { plan } = useAuth();
  const allowed = (to: string) => { const f = featureForPath(to); return f === null || canUse(plan, f); };
  // Never send someone to a page their plan does not include: skip to the next step they can open.
  const next = j.next && allowed(j.next.to) ? j.next : j.steps.find((s) => !s.done && allowed(s.to)) ?? null;
  const lockedAhead = !next && j.steps.some((s) => !s.done);

  return (
    <section aria-label="Start here" className="space-y-4">
      <PendingDiagnosticCard />
      <p className="max-w-3xl text-base">{VALUE_LINE}</p>

      <div className="grid gap-3 md:grid-cols-3">
        {PHASES.map((p) => {
          const steps = j.steps.filter((s) => s.phase === p.id);
          const done = steps.filter((s) => s.done).length;
          return (
            <Card key={p.id} className="shadow-none">
              <CardContent className="space-y-1 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary font-mono text-xs font-semibold text-primary-foreground">{p.n}</span>
                  <span className="text-sm font-semibold">{p.title}</span>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">{done}/{steps.length}</span>
                </div>
                <p className="text-xs font-medium">{p.verb}</p>
                <p className="text-xs text-muted-foreground">You get: {p.produces}.</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {next && (
        <Card className="border-primary/40 bg-primary/5 shadow-sm">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="min-w-0 max-w-2xl">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">Your next step</div>
              <div className="mt-1 text-lg font-semibold leading-snug">{next.title}</div>
              <div className="mt-1 text-sm text-muted-foreground">You get: {next.makes}. {next.status}.</div>
            </div>
            <Button asChild size="lg"><Link to={next.to}>{next.cta} <ArrowRight className="h-4 w-4" /></Link></Button>
          </CardContent>
        </Card>
      )}
      {lockedAhead && (
        <Card className="shadow-none">
          <CardContent className="flex flex-wrap items-center gap-2 p-4 text-sm">
            <Lock className="h-4 w-4 text-muted-foreground" />
            <span>The next steps (design, stress-test, roadmap) are part of Pro. You can try all of them on the demo company without an account.</span>
          </CardContent>
        </Card>
      )}
      {!next && !lockedAhead && (
        <Card className="border-success/40 bg-success/10 shadow-none">
          <CardContent className="p-4 text-sm"><span className="font-semibold">All six steps done.</span> Keep improving: open Review to see what is still weak.</CardContent>
        </Card>
      )}

      <div className="space-y-2">
        <h2 className="text-sm font-semibold">Which company are you working on?</h2>
        <ModeChooser />
        {editingNames || (own && !m.orgName) ? (
          <div className="space-y-1">
            <CompanyDetails />
            {editingNames && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditingNames(false)}>Done</Button>}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Company: <span className="font-medium text-foreground">{companyLabel(m)}</span> · Data governance team: <span className="font-medium text-foreground">{officeLabel(m)}</span></span>
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditingNames(true)}>Edit names</Button>
          </div>
        )}
      </div>

      <Card className="shadow-none">
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-semibold">Your checklist</div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">{j.doneCount} of {j.steps.length} done</span>
              <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={openTour}><PlayCircle className="h-3.5 w-3.5" />Take the tour</Button>
            </div>
          </div>
          <Progress value={j.percent} className="h-2" aria-label="Checklist progress" />
          <ol className="grid gap-1.5 md:grid-cols-2">
            {j.steps.map((s, idx) => (
              <li key={s.id}>
                <Link to={s.to} className={cn("flex items-start gap-2 rounded-md border p-2 hover:bg-muted", s.id === next?.id && "border-primary/50 bg-primary/5")}>
                  {s.done ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 text-sm font-medium">{idx + 1}. {s.title}{!allowed(s.to) && <span className="ml-1 flex items-center gap-0.5 rounded bg-muted px-1 text-[10px] font-medium text-muted-foreground"><Lock className="h-2.5 w-2.5" />Pro</span>}</span>
                    <span className="block text-xs text-muted-foreground">{s.status}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </section>
  );
}

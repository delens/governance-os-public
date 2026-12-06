import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { PublicShell } from "@/components/gov/PublicShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CONFIDENCE, DIAGNOSTIC, type Confidence } from "@/domain/diagnostic";
import { MISSIONS } from "@/domain/missions";
import { MATURITY_LEVELS } from "@/domain/practice";
import { submitDiagnostic } from "@/lib/cloud/diagnostics";
import { isCloudConfigured } from "@/lib/cloud/client";
import { savePendingDiagnostic } from "@/lib/pending-diagnostic";
import { toast } from "sonner";

export const Route = createFileRoute("/try")({
  head: () => ({ meta: [
    { title: "Assess your own company · Governance OS" },
    { name: "description", content: "Three short workplace situations give a maturity snapshot and a 90-day starting plan. No account needed." },
    { property: "og:title", content: "Assess your own company · Governance OS" },
    { property: "og:description", content: "Three short workplace situations give a maturity snapshot and a 90-day starting plan. No account needed." },
  ] }),
  component: TryDiagnostic,
});

const QUICK = DIAGNOSTIC.filter((q) => q.inQuick);

function TryDiagnostic() {
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [confidence, setConfidence] = useState<Record<string, Confidence>>({});
  const [openId, setOpenId] = useState(QUICK[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const current = QUICK.find((q) => q.id === openId) ?? QUICK[0];
  const answered = QUICK.filter((q) => answers[q.id] != null).length;
  const ready = answered === QUICK.length;

  const onSubmit = async () => {
    if (!ready) return;
    setBusy(true);
    const payload = { answers, notes, confidence };
    savePendingDiagnostic(payload);
    try {
      if (isCloudConfigured()) {
        const shareId = await submitDiagnostic(payload);
        sessionStorage.setItem("govos-public-diagnostic", JSON.stringify({ shareId, ...payload }));
        await navigate({ to: "/results/$shareId", params: { shareId } });
        return;
      }
      sessionStorage.setItem("govos-public-diagnostic", JSON.stringify({ shareId: "local", ...payload }));
      await navigate({ to: "/results/$shareId", params: { shareId: "local" } });
    } catch (err) {
      sessionStorage.setItem("govos-public-diagnostic", JSON.stringify({ shareId: "local", ...payload }));
      toast.message(err instanceof Error ? err.message : "The result was kept in this browser only.");
      await navigate({ to: "/results/$shareId", params: { shareId: "local" } });
    } finally {
      setBusy(false);
    }
  };

  const progress = useMemo(() => `${answered} of ${QUICK.length}`, [answered]);

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl px-4 py-7 sm:py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Assess your own company</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Optional. Three short workplace situations. Pick the behaviour closest to what happens today — not a quiz. You can look around the Halvard Group demo first, without answering anything.
        </p>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Open a situation and pick the option that matches today. Options run from <span className="font-medium text-foreground">Ad hoc</span> (improvised) to <span className="font-medium text-foreground">Leading</span> (improved on purpose). Notes are optional.
        </p>
        <p className="mt-3 text-sm"><Link to="/overview" className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4 hover:text-primary/80"><span aria-hidden="true">←</span>Back to the Halvard Group demo</Link></p>
        <p className="mt-4 inline-flex rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-xs">{progress} answered</p>

        <ol className="mt-6 grid gap-2">
          {QUICK.map((q, i) => {
            const val = answers[q.id];
            const active = current?.id === q.id;
            return (
              <li key={q.id}>
                <button type="button" onClick={() => setOpenId(q.id)}
                  className={cn("flex w-full items-start gap-3 rounded-xl border bg-card p-3.5 text-left shadow-xs transition-[border-color,box-shadow,background-color] hover:border-primary/40 hover:shadow-card", active && "border-primary bg-primary/[0.045] ring-1 ring-primary/30")}>
                  <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs", val ? "bg-success/15 text-success" : "bg-muted text-muted-foreground")}>{val ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{q.title}</span>
                      <Badge variant="outline" className="text-xs">{MISSIONS.find((x) => x.id === q.missionId)?.short}</Badge>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{q.situation}</span>
                  </span>
                </button>
                {active && current && (
                  <div className="content-enter mt-2 space-y-4 rounded-xl border bg-card p-4 shadow-card sm:p-5">
                    <p className="text-sm font-medium leading-relaxed">{current.situation}</p>
                    <fieldset className="space-y-2">
                      <legend className="sr-only">What happens today</legend>
                      {current.levels.map((label, idx) => {
                        const n = idx + 1;
                        const on = (answers[current.id] ?? 0) === n;
                        return (
                          <label key={n} className={cn("flex min-h-11 cursor-pointer gap-3 rounded-lg border bg-background p-3.5 text-sm leading-relaxed transition-[border-color,background-color,box-shadow] hover:border-primary/40 hover:bg-accent/40", on && "border-primary bg-primary/[0.055] shadow-xs")}>
                            <input type="radio" className="mt-1 h-4 w-4 shrink-0 accent-primary" name={current.id} checked={on} onChange={() => setAnswers((a) => ({ ...a, [current.id]: n }))} />
                            <span>
                              {answers[current.id] !== undefined && <span className="block text-xs font-medium text-muted-foreground" data-testid="level-name">{MATURITY_LEVELS[idx]!.name}</span>}
                              {label}
                            </span>
                          </label>
                        );
                      })}
                    </fieldset>
                    <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
                      <div>
                        <div className="mb-1 text-xs font-medium text-muted-foreground">Notes or evidence (optional)</div>
                        <Textarea className="min-h-20 text-sm" maxLength={400} value={notes[current.id] ?? ""} placeholder="A policy, a ticket, a meeting — optional, up to 400 characters."
                          onChange={(e) => setNotes((n) => ({ ...n, [current.id]: e.target.value }))} />
                      </div>
                      <div>
                        <div className="mb-1 text-xs font-medium text-muted-foreground">How sure are you?</div>
                        <Select value={confidence[current.id] ?? ""} onValueChange={(v) => setConfidence((c) => ({ ...c, [current.id]: v as Confidence }))}>
                          <SelectTrigger className="h-9" aria-label="Confidence"><SelectValue placeholder="Optional" /></SelectTrigger>
                          <SelectContent>{CONFIDENCE.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                    {answers[current.id] !== undefined && (() => {
                      const next = QUICK.slice(QUICK.indexOf(current) + 1).find((x) => answers[x.id] === undefined) ?? QUICK.find((x) => answers[x.id] === undefined);
                      return next ? (
                        <div className="flex justify-end" data-testid="try-next">
                          <Button size="sm" variant="outline" onClick={() => setOpenId(next.id)}>Next situation: {next.title}</Button>
                        </div>
                      ) : null;
                    })()}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <div className="sticky bottom-3 z-10 mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background/95 p-3 shadow-raised backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none">
          <p className="text-sm text-muted-foreground">{ready ? "Ready when you are." : `Answer the remaining ${QUICK.length - answered} to see your report.`}</p>
          <Button disabled={!ready || busy} onClick={() => void onSubmit()}>{busy ? "Saving…" : "See my report"}</Button>
        </div>
      </div>
    </PublicShell>
  );
}

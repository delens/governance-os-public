import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { GitCompare, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/gov/ui";
import { cn } from "@/lib/utils";
import { useModel } from "@/store/model";
import { buildReport } from "@/domain/engine/report";
import { healthReadiness } from "@/domain/engine/health-readiness";
import { compareModels, type ModelDiff } from "@/domain/engine/compare";
import { parseModelFile } from "@/domain/engine/model-file";
import { teamView } from "@/domain/engine/team-view";
import type { Severity } from "@/domain/types";

export const Route = createFileRoute("/pack")({
  head: () => ({ meta: [
    { title: "Committee pack · Governance OS" },
    { name: "description", content: "A short printable pack for a data governance committee: health, top findings, what changed and who answers for what." },
    { property: "og:title", content: "Committee pack · Governance OS" },
    { property: "og:description", content: "Health, top findings, what changed and who answers for what, on one printable pack." },
  ] }),
  component: PackPage,
});

const SEV: Record<Severity, string> = { critical: "text-destructive", high: "text-destructive", medium: "text-warning-foreground", low: "text-muted-foreground" };
const SHOWN_CHANGES = 4;

function Section({ n, title, children, note, breakBefore }: { n: number; title: string; children: ReactNode; note?: string; breakBefore?: boolean }) {
  return (
    <section className={cn("report-section mt-8", breakBefore && "print:break-before-page")} data-testid={`pack-section-${n}`}>
      <h2 className="border-b pb-1 text-base font-semibold">{n}. {title}</h2>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Fig({ label, value, sub }: { label: string; value: ReactNode; sub?: string | undefined }) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-mono text-xl font-semibold">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function PackPage() {
  const m = useModel();
  const r = useMemo(() => buildReport(m), [m]);
  const s = r.summary;
  const ready = healthReadiness(m);
  const tv = useMemo(() => teamView(m), [m]);
  const file = useRef<HTMLInputElement>(null);
  const [diff, setDiff] = useState<ModelDiff | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const res = parseModelFile(await f.text());
      if (!res.ok) { setDiff(null); setError(res.error); return; }
      setFileName(f.name);
      setDiff(compareModels(res.model, m));
    } catch { setDiff(null); setError("The file could not be read."); }
    finally { if (file.current) file.current.value = ""; }
  };
  const health = (h: number | null) => (h === null ? "not scored" : `${h}`);
  const n = (x: number) => (x === 0 ? "·" : x);
  let section = 0;
  return (
    <div className="mx-auto max-w-4xl">
      <div className="print:hidden">
        <PageHeader title="Committee pack" desc="A short pack for the committee, built from the model as it is now: health, top findings, what changed since a saved file (optional) and who answers for what. Print it or save it as PDF."
          actions={<Button onClick={() => window.print()} data-testid="pack-print"><Printer className="h-4 w-4" />Print or save as PDF</Button>} />
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-3 text-sm" data-testid="pack-compare-picker">
          <input ref={file} type="file" accept="application/json,.json" className="hidden" data-testid="pack-file" onChange={(e) => void onFile(e.target.files?.[0])} />
          <Button variant="outline" size="sm" onClick={() => file.current?.click()}><GitCompare className="h-4 w-4" />{diff ? "Choose another saved file" : "Add “what changed” from a saved file"}</Button>
          <span className="text-xs text-muted-foreground">{diff ? <>Comparing with <span className="font-medium">{fileName}</span>. The file stays on this computer and nothing is opened or replaced.</> : "Optional. Without a file the pack has no “what changed” section."}</span>
          {error && <span className="text-xs text-destructive" role="alert">{error}</span>}
        </div>
      </div>
      <article className="report rounded-lg border bg-background p-6 sm:p-10 print:border-0 print:p-0" data-testid="pack">
        <header>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Data governance · committee pack</p>
          <h2 className="mt-1 text-2xl font-semibold">{r.company}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{r.office} · {r.date} · model version {r.modelVersion}{r.kind === "demo" ? " · demo company, made up" : ""}</p>
        </header>

        <Section n={++section} title="Health summary">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fig label="Model health" value={ready.scored ? `${s.health}/100` : "Not scored"} sub={ready.scored ? undefined : "add " + ready.missing.join(" and ")} />
            <Fig label="Maturity" value={`${s.maturity} / 5`} sub={s.maturityName} />
            <Fig label="Critical data owned" value={`${s.owned}%`} sub="with a named owner" />
            <Fig label="Open data issues" value={s.openIssues} sub={`${s.criticalIssues} critical`} />
          </div>
          <p className="mt-3 text-sm leading-relaxed">
            {ready.scored ? <>Model health is <strong>{s.health}/100</strong>. </> : <>{ready.note} </>}
            {r.people.named} of {r.people.roles} roles have a named person{r.people.vacant.length ? `, ${r.people.vacant.length} ${r.people.vacant.length === 1 ? "role is" : "roles are"} vacant` : ""}. Mission coverage averages {s.coverage}%.
          </p>
        </Section>

        <Section n={++section} title="Top findings" note="The most severe weaknesses the checks found, with the fix.">
          {r.gaps.length === 0 ? <p className="text-sm text-muted-foreground">No gaps found.</p> : (
            <table className="w-full border-collapse text-left text-sm" data-testid="pack-findings">
              <thead><tr>{["Severity", "Finding", "Fix"].map((h) => <th key={h} className="border-b py-1.5 pr-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{h}</th>)}</tr></thead>
              <tbody>{r.gaps.map((g, i) => (
                <tr key={i} className="break-inside-avoid align-top">
                  <td className={cn("border-b border-border/60 py-1.5 pr-3 font-medium capitalize", SEV[g.severity])}>{g.severity}</td>
                  <td className="border-b border-border/60 py-1.5 pr-3">{g.title}</td>
                  <td className="border-b border-border/60 py-1.5 pr-3 text-muted-foreground">{g.fix}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </Section>

        {diff && (
          <Section n={++section} title={`What changed since ${fileName}`} note={`Saved model version ${diff.before.version}, compared with now (version ${diff.now.version}). ${diff.total === 0 ? "No differences in the records compared." : `${diff.total} difference${diff.total === 1 ? "" : "s"}.`}`}>
            <div data-testid="pack-changed">
              <dl className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded border p-2"><dt className="text-muted-foreground">Model health</dt><dd className="font-mono text-sm">{health(diff.before.health)} → {health(diff.now.health)}</dd></div>
                <div className="rounded border p-2"><dt className="text-muted-foreground">Maturity</dt><dd className="font-mono text-sm">{diff.before.maturity} → {diff.now.maturity}</dd></div>
                <div className="rounded border p-2"><dt className="text-muted-foreground">Open findings</dt><dd className="font-mono text-sm">{diff.before.findings} → {diff.now.findings}</dd></div>
              </dl>
              <ul className="mt-3 space-y-2 text-sm">
                {diff.groups.filter((g) => g.added.length + g.removed.length + g.changed.length > 0).map((g) => {
                  const lines = [...g.added.map((t) => `Added: ${t}`), ...g.removed.map((t) => `Removed: ${t}`), ...g.changed.map((c) => `Changed: ${c.name} (${c.what.join("; ")})`)];
                  return (
                    <li key={g.label} className="break-inside-avoid">
                      <span className="font-medium">{g.label}</span> <span className="text-muted-foreground">· {g.added.length} added, {g.removed.length} removed, {g.changed.length} changed</span>
                      <ul className="ml-4 list-disc text-xs">{lines.slice(0, SHOWN_CHANGES).map((l, i) => <li key={i}>{l}</li>)}{lines.length > SHOWN_CHANGES && <li className="text-muted-foreground">and {lines.length - SHOWN_CHANGES} more</li>}</ul>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Section>
        )}

        <Section n={++section} title="Who answers for what" note="Every role against the kind of thing it owns, stewards or looks after. The last line is what nobody answers for yet." breakBefore>
          {tv.rows.length === 0 && tv.unowned.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is owned yet.</p> : (
            <>
              <div className="overflow-x-auto print:overflow-visible">
              <table className="pack-matrix w-full border-collapse text-left text-xs" data-testid="pack-matrix">
                <thead>
                  <tr>
                    <th className="border-b py-1.5 pr-2 align-bottom text-xs font-medium uppercase tracking-wide text-muted-foreground">Role</th>
                    {tv.kinds.map((k) => <th key={k} className="border-b px-1 align-bottom text-[11px] font-medium text-muted-foreground"><span className="pack-vh">{k}</span></th>)}
                    <th className="border-b px-1 text-right align-bottom text-[11px] font-medium text-muted-foreground">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {tv.rows.map((x) => (
                    <tr key={x.roleId} className="break-inside-avoid" data-testid="pack-matrix-row">
                      <td className="border-b border-border/60 py-1 pr-2"><div className="font-medium">{x.role}</div><div className="text-[10px] text-muted-foreground">{x.person || "No person named"}</div></td>
                      {tv.kinds.map((k) => <td key={k} className="border-b border-border/60 px-1 text-center tabular-nums">{n(x.counts[k] ?? 0)}</td>)}
                      <td className="border-b border-border/60 px-1 text-right font-semibold tabular-nums">{x.total}</td>
                    </tr>
                  ))}
                  <tr className="break-inside-avoid">
                    <td className="py-1 pr-2 font-medium text-destructive">No owner</td>
                    {tv.kinds.map((k) => { const c = tv.unowned.filter((u) => u.kind === k).length; return <td key={k} className={cn("px-1 text-center tabular-nums", c > 0 && "font-medium text-destructive")}>{n(c)}</td>; })}
                    <td className="px-1 text-right font-semibold tabular-nums text-destructive">{tv.unowned.length}</td>
                  </tr>
                </tbody>
              </table>
              </div>
              {tv.unowned.length > 0 && (
                <div className="mt-4 text-xs" data-testid="pack-unowned">
                  <div className="font-medium">Nobody answers for these ({tv.unowned.length})</div>
                  <ul className="mt-1 columns-2 gap-6">
                    {tv.unowned.slice(0, 30).map((u, i) => <li key={i} className="break-inside-avoid"><span className="text-muted-foreground">{u.kind}: </span>{u.label}</li>)}
                  </ul>
                  {tv.unowned.length > 30 && <p className="mt-1 text-muted-foreground">and {tv.unowned.length - 30} more. The full list is under Operating model, Who answers for what.</p>}
                </div>
              )}
            </>
          )}
        </Section>
      </article>
      <p className="mt-4 text-xs text-muted-foreground print:hidden">Looking for the longer document? <Link to="/report" className="underline">Steering committee report</Link>.</p>
    </div>
  );
}

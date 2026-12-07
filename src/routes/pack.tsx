import { createFileRoute, Link } from "@tanstack/react-router";
import { maturityFigure, seatCounts } from "@/domain/engine/maturity";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { GitCompare, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, StatFigure } from "@/components/gov/ui";
import { ExceptionsPair } from "@/components/gov/ExceptionsPair";
import { healthTone, issuesTone, ownedTone, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useModel } from "@/store/model";
import { buildReport } from "@/domain/engine/report";
import { healthReadiness } from "@/domain/engine/health-readiness";
import { compareModels, type ModelDiff } from "@/domain/engine/compare";
import { parseModelFile } from "@/domain/engine/model-file";
import { teamView } from "@/domain/engine/team-view";
import { nis2Facts, nis2Overview } from "@/domain/engine/nis2";
import { packCostLine, packDecisions, regulatoryRisk, uncoveredSummary, type Light } from "@/domain/engine/pack";
import { currencyNote, formatMoney } from "@/domain/engine/cost";
import type { Severity } from "@/domain/types";

export const Route = createFileRoute("/pack")({
  head: () => ({ meta: [
    { title: "Committee pack · Governance OS" },
    { name: "description", content: "A short printable pack for a data governance committee: health, top findings, what changed and who answers for what." },
    { property: "og:title", content: "Committee pack · Governance OS" },
    { property: "og:description", content: "Health, top findings, what changed and who answers for what, on one printable pack." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PackPage,
});

const SEV: Record<Severity, string> = { critical: "text-destructive", high: "text-destructive", medium: "text-warning-foreground", low: "text-muted-foreground" };
const SHOWN_CHANGES = 4;
const LIGHT: Record<Light, { dot: string; label: string }> = {
  red: { dot: "bg-destructive", label: "Act now" }, amber: { dot: "bg-warning", label: "Gap" }, green: { dot: "bg-success", label: "OK" },
  none: { dot: "border border-muted-foreground/60 bg-transparent", label: "Nothing to check yet" },
};

function Section({ n, title, children, note, breakBefore }: { n: number; title: string; children: ReactNode; note?: string; breakBefore?: boolean }) {
  return (
    <section className={cn("report-section mt-8 print:mt-0", breakBefore && "print:break-before-page")} data-testid={`pack-section-${n}`}>
      <h2 className="border-b border-primary/30 pb-2 text-xl font-semibold tracking-tight print:text-base print:tracking-normal">{n}. {title}</h2>
      {note && <p className="mt-2 text-sm leading-relaxed text-muted-foreground print:text-xs">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Fig({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  return <StatFigure className="px-3 py-3 sm:px-4 print:px-3 print:py-2" label={label} value={value} sub={sub} tone={tone} />;
}

function PackPage() {
  const m = useModel();
  const r = useMemo(() => buildReport(m), [m]);
  const s = r.summary;
  const ready = healthReadiness(m);
  const tv = useMemo(() => teamView(m), [m]);
  const money = (x: number) => formatMoney(m, x);
  const decisions = useMemo(() => packDecisions(m, r, tv), [m, r, tv]);
  const costLine = packCostLine(m, r, money);
  const sp = r.sincePeriod;
  const risk = useMemo(() => regulatoryRisk(m), [m]);
  const nis2Line = useMemo(() => nis2Facts(nis2Overview(m)), [m]);
  const uncovered = useMemo(() => uncoveredSummary(m, tv), [m, tv]);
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
  const n = (x: number) => (x === 0 ? <span className="text-muted-foreground/40">·</span> : x);
  let section = 0;
  return (
    <div className="mx-auto min-w-0 max-w-[60rem]">
      <div className="print:hidden">
        <PageHeader title="Committee pack" desc="A short pack for the committee, built from the model as it is now: health and cost, the decisions to take, the next 90 days, what changed since the last closed period, the top findings and who answers for what. Print it or save it as PDF."
          actions={<Button onClick={() => window.print()} data-testid="pack-print"><Printer className="h-4 w-4" />Print or save as PDF</Button>} />
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-3 text-sm" data-testid="pack-compare-picker">
          <input ref={file} type="file" accept="application/json,.json" className="hidden" data-testid="pack-file" onChange={(e) => void onFile(e.target.files?.[0])} />
          <Button variant="outline" size="sm" onClick={() => file.current?.click()}><GitCompare className="h-4 w-4" />{diff ? "Choose another saved file" : "Compare with a saved file instead"}</Button>
          <span className="text-xs text-muted-foreground">{diff ? <>Comparing with <span className="font-medium">{fileName}</span>. The file stays on this computer and nothing is opened or replaced.</> : sp ? `Optional. By default “what changed” compares with the last closed period (${sp.since.label}).` : "Optional. Close a period to get “what changed” without a file."}</span>
          {error && <span className="text-xs text-destructive" role="alert">{error}</span>}
        </div>
      </div>
      <div className="rounded-xl bg-muted/60 p-2 sm:p-6 print:rounded-none print:bg-transparent print:p-0">
      <article className="report min-w-0 rounded-md border bg-card p-4 text-card-foreground shadow-md [overflow-wrap:anywhere] sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none" data-testid="pack">
        <style>{`
          [data-testid="pack"] .pack-matrix { font-size: 12px; }
          [data-testid="pack"] .pack-vh { max-height: none; }
          @page pack-landscape { size: A4 landscape; }
          @media print {
            [data-testid="pack-appendix"] { page: pack-landscape; break-before: page; }
            body:has([data-testid="pack"]) [data-sonner-toaster] { display: none !important; }
            [data-testid="pack"] .pack-matrix { font-size: 8pt; }
            [data-testid="pack"] .pack-matrix td, [data-testid="pack"] .pack-matrix th { padding-top: 2px; padding-bottom: 2px; }
            [data-testid="pack-findings"] th:first-child,
            [data-testid="pack-findings"] td:first-child { white-space: nowrap; }
            [data-testid="pack"] .pack-first-page .report-section { margin-top: 20px; }
            [data-testid="pack"] .pack-decisions > li { padding-top: 6px; padding-bottom: 6px; }
          }
        `}</style>
        <div className="pack-first-page">
          <header className="border-t-4 border-primary pt-5 print:pt-3">
            <h2 className="text-3xl font-semibold sm:text-4xl print:text-3xl">{r.company}</h2>
            <p className="mt-2 text-xl font-medium print:text-lg">Data governance committee pack</p>
            <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-sm print:mt-3">
              <div><dt className="text-xs text-muted-foreground">Prepared by</dt><dd className="mt-1 font-medium">{r.office}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Date</dt><dd className="mt-1">{r.date}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Model version</dt><dd className="mt-1 font-mono">{r.modelVersion}</dd></div>
            </dl>
            {r.kind === "demo" && <p className="mt-3 text-xs text-muted-foreground">Demo company, made up</p>}
          </header>

          <div className="mt-6 grid grid-cols-2 divide-x divide-border border-y bg-muted/30 sm:grid-cols-5 print:mt-4 print:grid-cols-5">
            <Fig label="Model health" value={ready.scored ? `${s.health}/100` : "Not scored"} sub={ready.scored ? <ExceptionsPair m={m} /> : "add " + ready.missing.join(" and ")} tone={ready.scored ? healthTone(s.health) : undefined} />
            <Fig label="Maturity" {...maturityFigure(m, s.maturity, s.maturityName)} />
            <Fig label="Critical data owned" value={`${s.owned}%`} sub="with a named owner" tone={ownedTone(s.owned)} />
            <Fig label="Open data issues" value={s.openIssues} sub={`${s.criticalIssues} critical`} tone={issuesTone(s.openIssues, s.criticalIssues)} />
            <Fig label="Cost of poor quality" value={r.exposure ? money(r.exposure.total) : "—"} sub={r.exposure ? (sp?.exposure && sp.exposure.before !== sp.exposure.now ? `a month, was ${money(sp.exposure.before)}` : "a month, estimated") : "no estimates yet"} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground" data-testid="pack-asof">
            Figures as at {r.date}, read from the model when the pack was opened.{" "}
            {diff ? <>Changes are measured against the saved file {fileName}.</> : sp ? <>Changes are measured against the last closed period, {sp.since.label} (closed {sp.since.at.slice(0, 10)}).</> : <>No period has been closed yet, so there is nothing to compare with.</>}
          </p>

          <Section n={++section} title="Executive summary">
            <h3 className="text-xs font-medium text-muted-foreground">Health summary</h3>
            <p className="mt-2 text-sm leading-relaxed">
              {ready.scored ? <>Model health is <strong>{s.health}/100</strong>. </> : <>{ready.note} </>}
              {(() => { const c = seatCounts(m); return <><strong>{c.vacant}</strong> {c.vacant === 1 ? "role is" : "roles are"} vacant{c.toName ? <>, {c.toName} starter seat{c.toName === 1 ? " is" : "s are"} still to name</> : null}, and {c.named} of {m.roles.length} roles have a named person. </>; })()}Mission coverage averages <strong>{s.coverage}%</strong>.
            </p>
            {costLine && <p className="mt-2 text-sm leading-relaxed" data-testid="pack-cost">{costLine}{currencyNote(m) ? ` ${currencyNote(m)}` : ""}</p>}
            <h3 className="mt-5 text-sm font-semibold print:mt-3">Decisions for the committee</h3>
            {decisions.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No decisions are waiting.</p> : (
              <ol className="pack-decisions mt-2 list-decimal space-y-0 divide-y pl-5 text-sm marker:font-mono marker:text-muted-foreground">
                {decisions.map((d, i) => (
                  <li key={i} className="break-inside-avoid py-2.5 pl-2 print:text-xs">
                    <div className="font-medium">{d.what}</div>
                    <p className="mt-0.5 leading-relaxed text-muted-foreground">{d.why ? `${d.why} ` : ""}<span className="text-foreground">Decided by: {d.who}.</span></p>
                  </li>
                ))}
              </ol>
            )}
            {r.next90Preview.length > 0 && (
              <div className="mt-5 break-inside-avoid print:mt-3" data-testid="pack-next90">
                <h3 className="text-sm font-semibold">The next 90 days</h3>
                <ul className="mt-2 space-y-1 text-sm">
                  {r.next90Preview.map((x, i) => <li key={i} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 print:text-xs"><span className="text-xs text-muted-foreground">{x.when}</span><span><span className="font-medium">{x.title}</span>{x.why ? <span className="text-muted-foreground"> · {x.why}</span> : null}</span></li>)}
                </ul>
              </div>
            )}
          </Section>

        </div>

          <Section n={++section} title="Critical reports and regulatory risk" breakBefore note="Worked out from the report register, the quality rules, the Article 30 records, the AI data rules and the system catalogue.">
            <ul className="divide-y border-y text-sm" data-testid="pack-risk">
              {risk.map((x) => (
                <li key={x.area} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-3 py-2 print:py-1 print:text-xs" data-testid="pack-risk-row" data-light={x.light}>
                  <span className="flex items-start gap-2 font-medium"><span aria-hidden className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full print:[print-color-adjust:exact]", LIGHT[x.light].dot)} />{x.area}</span>
                  <span><span className={cn("mr-1 text-xs font-semibold uppercase", x.light === "red" ? "text-destructive" : x.light === "amber" ? "text-warning-foreground" : x.light === "none" ? "text-muted-foreground" : "text-success")}>{LIGHT[x.light].label}<span className="sr-only">:</span></span> {x.what}</span>
                </li>
              ))}
            </ul>
            {nis2Line && <p className="mt-2 text-xs text-muted-foreground" data-testid="pack-nis2">NIS2 in numbers: {nis2Line}</p>}
          </Section>

        {sp && !diff && (
          <Section n={++section} title={`What changed since ${sp.since.label}`} note={`Compared with the period closed on ${sp.since.at.slice(0, 10)}.`}>
            <div data-testid="pack-since">
              <dl className="grid grid-cols-2 divide-y border-y sm:grid-cols-4 sm:divide-x sm:divide-y-0 print:grid-cols-4 print:divide-x print:divide-y-0">
                <div className="py-2 sm:pr-3"><dt className="text-xs text-muted-foreground">Model health</dt><dd className="mt-1 font-mono text-sm">{sp.health.before} → {sp.health.now}</dd></div>
                <div className="py-2 sm:px-3"><dt className="text-xs text-muted-foreground">Cost a month</dt><dd className="mt-1 font-mono text-sm">{sp.exposure ? `${money(sp.exposure.before)} → ${money(sp.exposure.now)}` : "—"}</dd></div>
                <div className="py-2 sm:px-3"><dt className="text-xs text-muted-foreground">Issues opened / closed</dt><dd className="mt-1 font-mono text-sm">{sp.issuesOpened.length} / {sp.issuesClosed.length}</dd></div>
                <div className="py-2 sm:pl-3"><dt className="text-xs text-muted-foreground">Findings fixed / new</dt><dd className="mt-1 font-mono text-sm">{sp.findingsFixed.length} / {sp.findingsNew.length}</dd></div>
              </dl>
              {sp.kpis.length > 0 && (
                <p className="mt-3 text-sm leading-relaxed">
                  <span className="font-medium">Measures that moved: </span>
                  {sp.kpis.slice(0, 6).map((k, i) => <span key={k.id}>{i ? "; " : ""}<span className={cn(k.better === true && "text-success", k.better === false && "text-destructive")}>{k.name} {k.before}{k.unit === "%" ? "%" : ""} → {k.now}{k.unit === "%" ? "%" : ""}</span></span>)}
                  {sp.kpis.length > 6 ? `; and ${sp.kpis.length - 6} more` : ""}.
                </p>
              )}
              {sp.findingsFixed.length > 0 && <p className="mt-2 text-sm text-muted-foreground"><span className="font-medium text-foreground">Fixed: </span>{sp.findingsFixed.slice(0, 4).join("; ")}{sp.findingsFixed.length > 4 ? `; and ${sp.findingsFixed.length - 4} more` : ""}.</p>}
            </div>
          </Section>
        )}

        <Section n={++section} title="Top findings" note="The most severe weaknesses the checks found, with the fix." breakBefore>
          {r.gaps.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="pack-findings-none">No gaps found.</p> : (
            <table className="block w-full border-collapse text-left text-sm sm:table print:table" data-testid="pack-findings">
              <thead className="hidden sm:table-header-group print:table-header-group"><tr>{["Severity", "Finding", "Fix"].map((h) => <th key={h} className="whitespace-nowrap border-b py-2 pr-4 text-xs font-medium text-muted-foreground">{h}</th>)}</tr></thead>
              <tbody className="block sm:table-row-group print:table-row-group">{r.gaps.map((g, i) => (
                <tr key={i} className="mb-3 block break-inside-avoid border-b pb-3 align-top sm:mb-0 sm:table-row sm:border-0 sm:pb-0 print:table-row print:border-0">
                  <td className={cn("block whitespace-nowrap py-0.5 sm:py-2 font-medium capitalize sm:table-cell sm:border-b sm:border-border/60 sm:pr-4 print:table-cell print:border-b print:pr-4", SEV[g.severity])}>{g.severity}</td>
                  <td className="block py-0.5 font-medium sm:py-2 sm:table-cell sm:border-b sm:border-border/60 sm:pr-4 print:table-cell print:border-b print:pr-4">{g.title}</td>
                  <td className="block py-0.5 leading-relaxed sm:py-2 text-muted-foreground sm:table-cell sm:border-b sm:border-border/60 print:table-cell print:border-b"><span className="font-medium text-foreground sm:hidden print:hidden">Fix: </span>{g.fix}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </Section>

        {diff && (
          <Section n={++section} title={`What changed since ${fileName}`} note={`Saved model version ${diff.before.version}, compared with now (version ${diff.now.version}). ${diff.total === 0 ? "No differences in the records compared." : `${diff.total} difference${diff.total === 1 ? "" : "s"}.`}`} breakBefore>
            <div data-testid="pack-changed">
              <dl className="mb-3 grid grid-cols-1 divide-y border-y sm:grid-cols-3 sm:divide-x sm:divide-y-0 print:grid-cols-3 print:divide-x print:divide-y-0">
                <div className="py-2 sm:pr-3"><dt className="text-xs text-muted-foreground">Model health</dt><dd className="mt-1 font-mono text-sm">{health(diff.before.health)} → {health(diff.now.health)}</dd></div>
                <div className="py-2 sm:px-3"><dt className="text-xs text-muted-foreground">Maturity</dt><dd className="mt-1 font-mono text-sm">{diff.before.maturity} → {diff.now.maturity}</dd></div>
                <div className="py-2 sm:pl-3"><dt className="text-xs text-muted-foreground">Open findings</dt><dd className="mt-1 font-mono text-sm">{diff.before.findings} → {diff.now.findings}</dd></div>
              </dl>
              <ul className="divide-y text-sm">
                {diff.groups.filter((g) => g.added.length + g.removed.length + g.changed.length > 0).map((g) => {
                  const lines = [...g.added.map((t) => `Added: ${t}`), ...g.removed.map((t) => `Removed: ${t}`), ...g.changed.map((c) => `Changed: ${c.name} (${c.what.join("; ")})`)];
                  return (
                    <li key={g.label} className="break-inside-avoid py-4">
                      <span className="font-medium">{g.label}</span> <span className="text-muted-foreground">· {g.added.length} added, {g.removed.length} removed, {g.changed.length} changed</span>
                      <ul className="mt-2 ml-4 list-disc space-y-1 text-sm leading-relaxed">{lines.slice(0, SHOWN_CHANGES).map((l, i) => <li key={i}>{l}</li>)}{lines.length > SHOWN_CHANGES && <li className="text-muted-foreground">and {lines.length - SHOWN_CHANGES} more</li>}</ul>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Section>
        )}

        <Section n={++section} title="Gaps in ownership" note="Vacant seats and what nobody answers for, by name. The full matrix of who answers for what is in the appendix.">
          {uncovered.length === 0 ? <p className="text-sm text-muted-foreground">Every item has a named owner and every seat that owns something has a person.</p> : (
            <ul className="divide-y border-y text-sm" data-testid="pack-uncovered">
              {uncovered.map((u, i) => <li key={i} className="grid gap-1 py-2 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] sm:gap-3 print:grid-cols-[16rem_minmax(0,1fr)] print:py-1 print:text-xs"><span className="font-medium text-destructive">{u.who}</span><span className="text-muted-foreground">{u.what}</span></li>)}
            </ul>
          )}
        </Section>

        <section className="report-section mt-8 print:mt-0" data-testid="pack-appendix">
          <h2 className="border-b border-primary/30 pb-2 text-xl font-semibold tracking-tight print:text-base print:tracking-normal">Appendix: who answers for what</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground print:text-xs">Every role against the kind of thing it owns, stewards or looks after. The last line is what nobody answers for yet.</p>
          <div className="mt-3">
          {tv.rows.length === 0 && tv.unowned.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is owned yet.</p> : (
            <>
              <table className="pack-matrix block w-full table-fixed border-collapse text-left sm:table print:table" data-testid="pack-matrix">
                <colgroup className="hidden sm:table-column-group print:table-column-group"><col className="w-[24%]" />{tv.kinds.map((k) => <col key={k} />)}<col className="w-[6%]" /></colgroup>
                <thead className="hidden sm:table-header-group print:table-header-group">
                  <tr>
                    <th className="border-b pb-3 pr-2 align-bottom font-medium text-muted-foreground">Role / person</th>
                    {tv.kinds.map((k) => <th key={k} className="border-b px-0.5 pb-3 text-center align-bottom font-medium text-muted-foreground"><span className="pack-vh">{k}</span></th>)}
                    <th className="border-b pb-3 text-right align-bottom font-medium text-muted-foreground">Total</th>
                  </tr>
                </thead>
                <tbody className="block sm:table-row-group print:table-row-group">
                  {tv.rows.map((x) => (
                    <tr key={x.roleId} className="block break-inside-avoid sm:table-row print:table-row" data-testid="pack-matrix-row">
                      <td className="block border-b border-border/60 py-3 sm:table-cell sm:pr-2 print:table-cell print:pr-2">
                        <div className="hidden sm:block print:block"><div className="font-medium">{x.role}</div><div className="mt-0.5 text-xs text-muted-foreground">{x.person || "No person named"}</div></div>
                        <p className="text-sm leading-relaxed sm:hidden print:hidden"><span className="font-medium">{x.role} ({x.person || "No person named"}): {x.total} items:</span> <span className="text-muted-foreground">{tv.kinds.filter((k) => (x.counts[k] ?? 0) > 0).map((k) => `${x.counts[k]} ${k.toLowerCase()}`).join(", ")}</span></p>
                      </td>
                      {tv.kinds.map((k) => <td key={k} className="hidden border-b border-border/60 px-0.5 text-center tabular-nums sm:table-cell print:table-cell">{n(x.counts[k] ?? 0)}</td>)}
                      <td className="hidden border-b border-border/60 text-right font-semibold tabular-nums sm:table-cell print:table-cell">{x.total}</td>
                    </tr>
                  ))}
                  <tr className="block break-inside-avoid bg-destructive/5 sm:table-row print:table-row">
                    <td className="block border-y border-destructive/20 py-3 sm:table-cell sm:pr-2 print:table-cell print:pr-2">
                      <span className="hidden font-semibold text-destructive sm:inline print:inline">No owner</span>
                      <p className="text-sm leading-relaxed sm:hidden print:hidden"><span className="font-semibold text-destructive">No owner: {tv.unowned.length} items:</span> <span className="text-muted-foreground">{tv.kinds.map((k) => ({ kind: k, count: tv.unowned.filter((u) => u.kind === k).length })).filter((x) => x.count > 0).map((x) => `${x.count} ${x.kind.toLowerCase()}`).join(", ") || "none"}</span></p>
                    </td>
                    {tv.kinds.map((k) => { const c = tv.unowned.filter((u) => u.kind === k).length; return <td key={k} className={cn("hidden border-y border-destructive/20 px-0.5 text-center tabular-nums sm:table-cell print:table-cell", c > 0 && "font-medium text-destructive")}>{n(c)}</td>; })}
                    <td className="hidden border-y border-destructive/20 text-right font-semibold tabular-nums text-destructive sm:table-cell print:table-cell">{tv.unowned.length}</td>
                  </tr>
                </tbody>
              </table>
              {tv.unowned.length > 0 && (
                <div className="mt-6 text-sm" data-testid="pack-unowned">
                  <div className="font-medium">Nobody answers for these ({tv.unowned.length})</div>
                  <ul className="mt-3 space-y-1 gap-6 sm:columns-2 print:columns-2">
                    {tv.unowned.slice(0, 30).map((u, i) => <li key={i} className="break-inside-avoid"><span className="text-muted-foreground">{u.kind}: </span>{u.label}</li>)}
                  </ul>
                  {tv.unowned.length > 30 && <p className="mt-1 text-muted-foreground">and {tv.unowned.length - 30} more. The full list is under Operating model, Who answers for what.</p>}
                </div>
              )}
            </>
          )}
          </div>
        </section>
      </article>
      </div>
      <p className="mt-4 text-xs text-muted-foreground print:hidden">Looking for the longer document? <Link to="/report" className="underline">Steering committee report</Link>.</p>
    </div>
  );
}

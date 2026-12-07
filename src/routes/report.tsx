import { issuesPastDeadline } from "@/domain/engine/day";
import { controlTestingSummary } from "@/domain/engine/control-testing";
import { maturityFigure, seatCounts, seatSub } from "@/domain/engine/maturity";
import { kpiRag } from "@/domain/engine/metrics";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, Flag, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, StatFigure } from "@/components/gov/ui";
import { ExceptionsPair } from "@/components/gov/ExceptionsPair";
import { issuesTone, ownedTone, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { currencyNote, exposureByOwner, formatMoney, type Exposure, type OwnerExposure } from "@/domain/engine/cost";
import { useGov, useModel } from "@/store/model";
import { toast } from "sonner";
import { buildReport, unattributedLine } from "@/domain/engine/report";
import { healthReadiness } from "@/domain/engine/health-readiness";
import { nis2Facts } from "@/domain/engine/nis2";
import type { Severity } from "@/domain/types";
import type { ReportData } from "@/domain/engine/report";

/** Money in the open model's currency (read at render; components here re-render when the model changes). */
const money = (n: number): string => formatMoney(useGov.getState().model, n);

export const Route = createFileRoute("/report")({
  head: () => ({ meta: [
    { title: "Steering committee report · Governance OS" },
    { name: "description", content: "A printable one-document summary of the data governance operating model for the steering committee." },
    { property: "og:title", content: "Steering committee report · Governance OS" },
    { property: "og:description", content: "A printable summary of the data governance operating model." },
  ] }),
  component: ReportPage,
});

const SEV: Record<Severity, string> = { critical: "text-destructive", high: "text-destructive", medium: "text-warning-foreground", low: "text-muted-foreground" };

/** A numbered report section. On a phone, sections after the first two fold behind their title and a one-line summary; print always shows everything. */
function Section({ n, title, children, note, summary }: { n: number; title: string; children: ReactNode; note?: string | undefined; summary?: string | undefined }) {
  const mobile = useIsMobile();
  const id = `report-s${n}`;
  const foldable = mobile && summary !== undefined;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => { if (window.location.hash === `#${id}`) setOpen(true); };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [id]);
  const shown = !foldable || open;
  return (
    <section id={id} className="report-section mt-8 scroll-mt-20" data-testid={`report-section-${n}`}>
      {foldable ? (
        <h2 className="border-b pb-1 text-base font-semibold">
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left print:min-h-0">
            <span className="min-w-0"><span className="block">{n}. {title}</span>{!open && <span className="block text-xs font-normal text-muted-foreground print:hidden">{summary}</span>}</span>
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform print:hidden", open && "rotate-180")} aria-hidden="true" />
          </button>
        </h2>
      ) : <h2 className="border-b pb-1 text-base font-semibold">{n}. {title}</h2>}
      <div className={cn(!shown && "hidden print:block")}>
        {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
        <div className="mt-3">{children}</div>
      </div>
    </section>
  );
}

/** Jump links to every section, on screen only. */
function Contents({ items }: { items: [n: number, title: string][] }) {
  return (
    <nav aria-label="Report contents" className="mt-4 flex flex-wrap gap-x-3 gap-y-1 border-y py-2 text-xs print:hidden">
      {items.map(([n, t]) => <a key={n} href={`#report-s${n}`} className="text-primary underline-offset-2 hover:underline">{n}. {t}</a>)}
    </nav>
  );
}

/** Long tables show the first CAP rows on screen with "Show all N"; paper always gets every row. */
const CAP = 5;
function T({ head, rows, empty, cap = CAP }: { head: string[]; rows: ReactNode[][]; empty: string; cap?: number }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const capped = !all && rows.length > cap;
  const over = (i: number) => capped && i >= cap;
  return (
    <>
      <div className="hidden overflow-x-auto sm:block print:block print:overflow-visible">
        <table className="w-full border-collapse text-left text-sm">
          <thead><tr>{head.map((h) => <th key={h} className="border-b py-1.5 pr-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} data-over={over(i) ? "1" : undefined} className={cn("break-inside-avoid align-top", over(i) && "hidden print:table-row")}>{r.map((c, j) => <td key={j} className="border-b border-border/60 py-1.5 pr-3">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {/* Phones: one card per row, first column as the title, the others as labelled lines. */}
      <ul className="space-y-2 sm:hidden print:hidden" data-testid="report-cards">
        {rows.map((r, i) => over(i) ? null : (
          <li key={i} className="rounded-md border p-3 text-sm">
            <div className="font-medium">{r[0]}</div>
            <dl className="mt-1 space-y-0.5">
              {r.slice(1).map((c, j) => (
                <div key={j} className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)] gap-2">
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">{head[j + 1]}</dt>
                  <dd className="min-w-0 break-words">{c}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      {rows.length > cap && (
        <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-muted-foreground print:hidden">
          <span>{all ? `All ${rows.length} rows` : `Showing ${cap} of ${rows.length}`}</span>
          <Button type="button" size="sm" variant="outline" data-testid="report-show-all" onClick={() => setAll((v) => !v)}>{all ? `Show first ${cap}` : `Show all ${rows.length}`}</Button>
          <span className="hidden sm:inline">Printing always includes every row.</span>
        </div>
      )}
    </>
  );
}

function Fig({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: string; tone?: Tone }) {
  return <StatFigure className="rounded-md border p-3" label={label} value={value} sub={sub} tone={tone} />;
}

function ReportPage() {
  const m = useModel();
  const closePeriod = useGov((st) => st.closePeriod);
  const r = useMemo(() => buildReport(m), [m]);
  const s = r.summary;
  const ct = controlTestingSummary(m);
  const kp = { green: m.kpis.filter((k) => kpiRag(m, k) === "green").length, red: m.kpis.filter((k) => kpiRag(m, k) === "red").length };
  const [fullPlan, setFullPlan] = useState(false);
  const planCapped = r.next90.length > r.next90Preview.length;
  return (
    <div className="mx-auto max-w-4xl">
      <div className="print:hidden">
        <PageHeader title="Steering committee report" desc="One document for the steering committee, built from the model as it is now. Use your browser’s “Save as PDF” to send it."
          actions={<div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => { const label = `Steering committee ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`; closePeriod(label); toast.success("Period closed", { description: `The next report compares with ${label}.` }); }}><Flag className="h-4 w-4" />Close period</Button>
            <Button asChild variant="outline"><Link to="/pack">Short committee pack</Link></Button>
            <Button onClick={() => window.print()}><Printer className="h-4 w-4" />Print or save as PDF</Button>
          </div>} />
      </div>
      <article className="report rounded-lg border bg-background p-6 sm:p-10 print:border-0 print:p-0" data-testid="report">
        <header>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Data governance · steering committee report</p>
          <h2 className="mt-1 text-2xl font-semibold">{r.company}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{r.office} · {r.date} · model version {r.modelVersion}{r.kind === "demo" ? " · demo company, made up" : ""}</p>
        </header>
        <Contents items={[[1, "Summary"], [2, "Since last period"], [3, "Top gaps"], [4, "Owners and vacancies"], [5, "Data quality"], [6, "Registers"], [7, "AI usage rules"], [8, "Open decisions"], [9, "Next 90 days"]]} />

        <Section n={1} title="Summary">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fig label="Maturity" {...maturityFigure(m, s.maturity, s.maturityName)} />
            <Fig label="Mission coverage" value={`${s.coverage}%`} sub="average of six missions" />
            <Fig label="Critical data owned" value={`${s.owned}%`} sub="with a named owner" tone={ownedTone(s.owned)} />
            <Fig label="Open data issues" value={s.openIssues} sub={`${s.criticalIssues} critical`} tone={issuesTone(s.openIssues, s.criticalIssues)} />
            <Fig label="Roles with a person" value={`${m.roles.filter((x) => x.holder).length} / ${m.roles.length}`} sub={seatSub(seatCounts(m))} />
            <Fig label="Controls working" value={`${ct.effective} / ${m.controls.length}`} sub={m.controls.length ? `${ct.partly + ct.failing} with findings, ${ct.overdue + ct.untested} overdue or untested` : "no controls yet"} />
            <Fig label="Measures on target" value={`${kp.green} / ${m.kpis.length}`} sub={m.kpis.length ? `${kp.red} off target` : "no measures yet"} />
            <Fig label="Past the deadline" value={issuesPastDeadline(m)} sub="open issues past their deadline" />
          </div>
          <p className="mt-3 text-sm leading-relaxed">{healthReadiness(m).scored
            ? <>Model health is <strong>{s.health}/100</strong> with {r.gaps.length ? `${r.gaps.length} top gap${r.gaps.length > 1 ? "s" : ""} listed below` : "no open gaps"}.</>
            : <>Model health is <strong>not scored yet</strong>: add {healthReadiness(m).missing.join(" and ")} first, because an empty model would score high for no reason. {r.gaps.length ? `The ${r.gaps.length} top gap${r.gaps.length > 1 ? "s" : ""} so far ${r.gaps.length > 1 ? "are" : "is"} listed below.` : ""}</>} {s.awaitingReview ? `${s.awaitingReview} delivered item${s.awaitingReview > 1 ? "s wait" : " waits"} for a reviewer's approval before counting as done.` : s.reviewedItems ? `All ${s.reviewedItems} delivered item${s.reviewedItems > 1 ? "s have" : " has"} been reviewed.` : "No mission item has been delivered yet, so nothing is waiting for review."}</p>
          {healthReadiness(m).scored && <ExceptionsPair m={m} className="mt-1" />}
          <div className="mt-3"><T cap={Infinity} head={["Mission", "Coverage", "Status", "Practice / target"]} empty="No missions." rows={r.missions.map((x) => [x.name, <span key="c" className="font-mono">{x.coverage}%</span>, x.status, x.assessed ? <span key="p" className="font-mono">{x.maturity} / {x.target}</span> : <span key="p" className="text-muted-foreground">Not started</span>])} /></div>
        </Section>

        <Section n={2} title="Since last period" summary={r.sincePeriod ? `Compared with ${r.sincePeriod.since.label}` : "No period closed yet"} note={r.sincePeriod ? `Compared with ${r.sincePeriod.since.label} (${new Date(r.sincePeriod.since.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}).` : undefined}>
          <SinceLastPeriod r={r} />
        </Section>

        <Section n={3} title="Top gaps" summary={`${r.gaps.length} gap${r.gaps.length === 1 ? "" : "s"}${r.gaps.filter((g) => g.severity === "critical").length ? `, ${r.gaps.filter((g) => g.severity === "critical").length} critical` : ""}`} note="The most severe weaknesses the checks found, with the fix.">
          <T head={["Severity", "Gap", "Fix"]} empty="No gaps found." rows={r.gaps.map((g) => [<span key="s" className={cn("font-medium capitalize", SEV[g.severity])}>{g.severity}</span>, g.title, <span key="f" className="text-muted-foreground">{g.fix}</span>])} />
        </Section>

        <Section n={4} title="Owners and vacancies" summary={`${r.people.vacant.length} vacant role${r.people.vacant.length === 1 ? "" : "s"}, ${r.people.cdesWithoutOwner.length} critical data element${r.people.cdesWithoutOwner.length === 1 ? "" : "s"} without an owner`}>
          <p className="text-sm">{r.people.named} of {r.people.roles} roles have a named person{r.people.unnamed ? `; ${r.people.unnamed} starter role${r.people.unnamed > 1 ? "s" : ""} still need${r.people.unnamed > 1 ? "" : "s"} one` : ""}. {r.people.cdesWithoutOwner.length ? `${r.people.cdesWithoutOwner.length} critical data element${r.people.cdesWithoutOwner.length > 1 ? "s have" : " has"} no named owner: ${r.people.cdesWithoutOwner.join(", ")}.` : "Every critical data element has a named owner."}</p>
          <div className="mt-3"><T head={["Vacant role", "Area"]} empty="No vacant roles." rows={r.people.vacant.map((v) => [v.role, v.area || "—"])} /></div>
          {r.findingsByOwner.length > 0 && (
            <div className="mt-3" data-testid="report-findings-by-owner">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Findings by owner</h3>
              <T head={["Owner", "Findings", "Critical", "High"]} empty="" rows={r.findingsByOwner.map((o) => [
                <Link key="o" to="/validate" search={{ owner: o.param }} className={cn("underline-offset-2 hover:underline", o.param === "none" && "font-medium text-destructive")}>{o.owner}</Link>,
                <span key="t" className="font-mono">{o.total}</span>,
                <span key="c" className={cn("font-mono", o.critical ? "text-destructive" : "text-muted-foreground")}>{o.critical}</span>,
                <span key="h" className="font-mono">{o.high}</span>,
              ])} />
              {r.findingsUnattributed > 0 && <p className="mt-1 text-xs text-muted-foreground" data-testid="report-model-wide">{unattributedLine(r.findingsUnattributed, r.findingsUnattributedTop)}</p>}
            </div>
          )}
        </Section>

        <Section n={5} title="Data quality" summary={`${r.dq.red} red, ${r.dq.amber} amber, ${r.issues.length} open issue${r.issues.length === 1 ? "" : "s"}`} note="Business rule results against the levels agreed with each owner, then open issues, most severe first.">
          {r.dq.total > 0 ? (
            <>
              <p className="text-sm">{r.dq.total} rule-to-CDE result{r.dq.total === 1 ? "" : "s"} from {r.dq.business} business rule{r.dq.business === 1 ? "" : "s"}{` (${r.dq.measured} measured by ${r.dq.technical} technical rule${r.dq.technical === 1 ? "" : "s"}, ${r.dq.business - r.dq.measured} typed in by hand)`}: <span className="font-medium text-success">{r.dq.green} green</span>, <span className="font-medium text-warning-foreground">{r.dq.amber} amber</span>, <span className="font-medium text-destructive">{r.dq.red} red</span>; {r.dq.onTarget} on target.</p>
              {r.dq.belowAcceptable.length > 0 && <div className="mt-3"><T head={["Rule", "Data", "Result", "Acceptable / minimum", "Owner"]} empty="" rows={r.dq.belowAcceptable.map((x) => [x.rule, x.cde, <span key="r" className={cn("whitespace-nowrap font-mono", x.status === "red" ? "text-destructive" : "text-warning-foreground")}>{x.result}% {x.status === "red" ? "red" : "amber"}</span>, <span key="l" className="whitespace-nowrap font-mono text-xs">{x.acceptable}% / {x.minimum}%</span>, x.owner])} /></div>}
            </>
          ) : <p className="text-sm text-muted-foreground">No business quality rules are linked to critical data yet.</p>}
          {r.exposure && <CostExposure e={r.exposure} owners={exposureByOwner(m, r.exposure)} />}
          <div className="mt-3" />
          <T head={["Issue", "Severity", "Stage", "Owner", "Due"]} empty="No open issues." rows={r.issues.map((i) => [i.title, <span key="s" className={cn("capitalize", SEV[i.severity])}>{i.severity}</span>, i.stage, i.owner, <span key="d" className="whitespace-nowrap font-mono text-xs">{i.due}</span>])} />
        </Section>

        <Section n={6} title="Registers" summary={`${r.registers.length} registers, ${r.registers.reduce((a, x) => a + x.openGaps, 0)} open gaps`} note="Master data, code lists, records of processing, retention, certified reports, traceability, documents, data contracts, policy exceptions, NIS2 incidents and NIS2 systems with their suppliers: how complete each register is and how many entries still have something to fix (the same counts as the Registers tabs).">
          <T cap={Infinity} head={["Register", "Entries", "State", "Open gaps"]} empty="No registers yet." rows={r.registers.map((x) => [x.register, <span key="e" className="font-mono">{x.entries}</span>, <span key="h" className="text-muted-foreground">{x.headline}</span>, <span key="g" className={cn("font-mono", x.openGaps ? "text-destructive" : "text-success")}>{x.openGaps}</span>])} />
          {r.nis2.light !== "none" && (
            <div className="mt-3 rounded-md border p-3 text-sm" data-testid="report-nis2" data-light={r.nis2.light}>
              <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full print:[print-color-adjust:exact]", r.nis2.light === "red" ? "bg-destructive" : r.nis2.light === "amber" ? "bg-warning" : "bg-success")} />
                NIS2 resilience: {r.nis2.light === "red" ? "act now" : r.nis2.light === "amber" ? "gap to close" : "no gap found"}
              </h3>
              <p>{r.nis2.what}</p>
              <p className="mt-1 text-xs text-muted-foreground">{nis2Facts(r.nis2)}</p>
            </div>
          )}
          {r.recallDrills.length > 0 && (
            <div className="mt-3" data-testid="report-drills">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recall drills (last {r.recallDrills.length})</h3>
              <T head={["Date", "Element and lot", "Result"]} empty="" rows={r.recallDrills.map((d) => [<span key="d" className="whitespace-nowrap font-mono text-xs">{d.date}</span>, d.label, <span key="r" className="text-muted-foreground">{d.detail}</span>])} />
            </div>
          )}
        </Section>

        <Section n={7} title="AI usage rules" summary={`${r.aiRules.length} rule${r.aiRules.length === 1 ? "" : "s"}`} note="Which data AI tools may use, the EU AI Act risk band, and whether prompts and outputs are logged.">
          <T head={["Data source", "AI use", "Risk band", "Logged", "Tools", "Last review"]} empty="No AI usage rules recorded yet." rows={r.aiRules.map((a) => [a.source, a.permission, a.risk, a.logged ? "Yes" : "No", a.tools, a.review])} />
        </Section>

        <Section n={8} title="Open decisions" summary={`${r.decisions.length} waiting`} note="What the committee or a named owner needs to decide.">
          <T head={["Decision", "Who"]} empty="Nothing waiting for a decision." rows={r.decisions.map((d) => [d.what, d.who])} />
        </Section>

        <Section n={9} title="Next 90 days" summary={`${r.next90.length} planned action${r.next90.length === 1 ? "" : "s"}`} note={planCapped ? (fullPlan ? `All ${r.next90.length} planned actions.` : `The ${r.next90Preview.length} most important of ${r.next90.length} planned actions, two per period. The full list is on the Roadmap.`) : undefined}>
          <T cap={Infinity} head={["When", "Action", "Why"]} empty="Nothing planned: answer the diagnostic to get a plan." rows={(fullPlan ? r.next90 : r.next90Preview).map((x) => [x.when, x.title, <span key="w" className="text-muted-foreground">{x.why}</span>])} />
          {planCapped && (
            <Button type="button" variant="link" size="sm" className="mt-1 h-auto px-0 print:hidden" aria-expanded={fullPlan} onClick={() => setFullPlan((v) => !v)}>
              {fullPlan ? "Show the short list" : `Show all ${r.next90.length}`}
            </Button>
          )}
        </Section>

        <footer className="mt-10 border-t pt-3 text-xs text-muted-foreground">Prepared with Governance OS from the operating model on {r.date}. Figures come from fixed rules in the model, not from an AI. References to the EU AI Act, GDPR and ISO standards are guidance, not legal advice.</footer>
      </article>
    </div>
  );
}

function fmt(v: number, unit: string) { return `${Math.round(v * 10) / 10}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}`; }

function SinceLastPeriod({ r }: { r: ReportData }) {
  const p = r.sincePeriod;
  if (!p) return <p className="text-sm text-muted-foreground">No period has been closed yet. Use “Close period” after the meeting, and the next report will show what moved: measures, issues opened and closed, and gaps fixed.</p>;
  const up = p.kpis.filter((k) => k.better).length;
  const down = p.kpis.length - up;
  const dh = p.health.now - p.health.before;
  return (
    <div className="space-y-3 text-sm" data-testid="since-last-period">
      <p>Model health <strong>{p.health.before} → {p.health.now}</strong> ({dh >= 0 ? "+" : ""}{dh}). {p.kpis.length ? `${up} measure${up === 1 ? "" : "s"} improved, ${down} got worse.` : "No measure moved."} {p.issuesOpened.length} issue{p.issuesOpened.length === 1 ? "" : "s"} opened and {p.issuesClosed.length} closed. {p.findingsFixed.length} gap{p.findingsFixed.length === 1 ? "" : "s"} fixed and {p.findingsNew.length} new. {p.changes.total} change{p.changes.total === 1 ? "" : "s"} in the log{p.changes.approvals ? `, ${p.changes.approvals} approval${p.changes.approvals === 1 ? "" : "s"}` : ""}.</p>
      {p.exposure && <p>Monthly cost of data failures <strong>{money(p.exposure.before)} → {money(p.exposure.now)}</strong>.</p>}
      {p.kpis.length > 0 && <T head={["Measure", "Then", "Now", ""]} empty="" rows={p.kpis.map((k) => [k.name, <span key="b" className="font-mono">{fmt(k.before, k.unit)}</span>, <span key="n" className="font-mono">{fmt(k.now, k.unit)}</span>, <span key="d" className={k.better ? "text-success" : "text-destructive"}>{k.better ? "better" : "worse"}</span>])} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <MiniList title="Issues opened" items={p.issuesOpened.map((i) => `${i.id} ${i.title}`)} />
        <MiniList title="Issues closed" items={p.issuesClosed.map((i) => `${i.id} ${i.title}`)} />
        <MiniList title="Gaps fixed" items={p.findingsFixed} />
        <MiniList title="New gaps" items={p.findingsNew} />
      </div>
      <p className="text-xs text-muted-foreground print:hidden">Every change is in the <Link to="/registers" search={{ tab: "changes" }} className="underline">change log</Link>.</p>
    </div>
  );
}

function CostExposure({ e, owners }: { e: Exposure; owners: OwnerExposure[] }) {
  return (
    <div className="mt-3 space-y-2 text-sm" data-testid="report-exposure">
      {currencyNote(useGov.getState().model) && <p className="text-xs font-medium text-warning-foreground" data-testid="currency-note">{currencyNote(useGov.getState().model)}</p>}
      <p>Estimated cost of these failures: <strong>{money(e.total)} a month</strong>{e.byDriver.length ? `, mostly ${e.byDriver.slice(0, 2).map((d) => d.driver).join(" and ")}` : ""}. Owners' estimates, counted once per failure.</p>
      <T head={["Top cost drivers", "Per month", "Items"]} empty="" rows={e.byDriver.slice(0, 5).map((d) => [<span key="d" className="capitalize">{d.driver}</span>, <span key="c" className="font-mono">{money(d.cost)}</span>, <span key="n" className="font-mono">{d.count}</span>])} />
      <T head={["Accountable owner", "Per month", "Items"]} empty="" rows={owners.slice(0, 6).map((o) => [o.ownerRoleId ? o.owner : <span key="o" className="text-destructive">{o.owner}</span>, <span key="c" className="font-mono">{money(o.cost)}</span>, <span key="n" className="font-mono">{o.count}</span>])} />
      <p className="text-xs text-muted-foreground">Largest single items: {e.items.slice(0, 3).map((i) => `${i.label} (${money(i.cost)})`).join("; ")}.</p>
    </div>
  );
}

function MiniList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title} ({items.length})</div>
      {items.length ? <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">{items.slice(0, 6).map((t) => <li key={t}>{t}</li>)}{items.length > 6 && <li className="list-none text-muted-foreground">and {items.length - 6} more</li>}</ul> : <p className="mt-1 text-xs text-muted-foreground">None.</p>}
    </div>
  );
}


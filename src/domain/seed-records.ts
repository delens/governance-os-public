import type { AuditEntry, ControlResult, CostDriver, DocumentRecord, ModelState, PeriodSnapshot } from "./types";
import { snapshotNow } from "./engine/periods";
import { findWeaknesses } from "./engine/validation";

const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const at = (offset: number, hour = 10) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 11) + `${String(hour).padStart(2, "0")}:00:00.000Z`;

/** The Halvard documents register, with deliberate gaps: one standard past review, one draft, one vacant owner, one self-approved. */
export function seedDocuments(): DocumentRecord[] {
  const D = (id: string, title: string, kind: DocumentRecord["kind"], version: string, ownerRoleId: string | null, approverRoleId: string | null, status: DocumentRecord["status"], approvedOn: string, reviewDue: string, summary: string): DocumentRecord =>
    ({ id, title, kind, version, ownerRoleId, approverRoleId, status, approvedOn, reviewDue, location: `Data office site / ${title}`, summary });
  return [
    D("doc-policy", "Data governance policy", "policy", "2.1", "r-cdo", "r-coo", "approved", day(-290), day(75), "Who owns data, who decides, and the minimum controls every domain applies."),
    D("doc-dq-std", "Data quality standard", "standard", "1.3", "r-dq-lead", "r-hodg", "approved", day(-445), day(-80), "Dimensions, target and acceptable levels, issue severities and closure times."),
    D("doc-class-std", "Data classification and handling standard", "standard", "1.0", "r-hodg", "r-cdo", "in-review", "", "", "Public, internal, confidential and personal data, and how each may be stored and shared."),
    D("doc-retention-std", "Retention and disposal standard", "standard", "1.1", "r-records", "r-cdo", "approved", day(-275), day(90), "How long each class of record is kept, the clock that starts it, and how disposal is evidenced."),
    D("doc-mdm-proc", "Master data change procedure", "procedure", "1.2", "r-ops-owner", "r-hodg", "approved", day(-200), day(165), "How a new supplier or material is requested, checked for duplicates and approved."),
    D("doc-issue-proc", "Data issue management procedure", "procedure", "2.0", "r-dq-lead", "r-hodg", "approved", day(-150), day(215), "Logging, triage, root cause, fix and closure of data issues."),
    D("doc-ai-guide", "AI acceptable use guideline", "guideline", "1.0", "r-ai-lead", "r-cdo", "approved", day(-185), day(180), "Which company data may go into which AI tools, and when a human must check the output."),
    D("doc-ropa", "Records of processing (GDPR Art. 30) export", "record", "2026-Q3", "r-records", "r-cdo", "approved", day(-9), day(170), "The register of processing activities as signed off for the period."),
  ];
}

/** A month of believable change-log lines so the log and "what changed" are not empty in the demo. */
export function seedAuditLog(m: ModelState): AuditEntry[] {
  const name = <T extends { id: string }>(list: T[] | undefined, id: string, key: keyof T, fallback: string) => String(list?.find((x) => x.id === id)?.[key] ?? fallback);
  const closed = m.dqIssues.find((i) => i.stage === "Closed");
  const rows: [number, Omit<AuditEntry, "id" | "at" | "version">][] = [
    [-29, { kind: "change", area: "Business rules", action: "changed", label: name(m.dqRules, "leadtime_unit_valid", "name", "Lead time unit valid"), detail: "target: 98 → 99" }],
    [-26, { kind: "change", area: "Roles", action: "changed", label: "Operations Data Owner", detail: "holder: — → Lukas Weber" }],
    [-24, { kind: "change", area: "Critical data", action: "added", label: name(m.cdes, "cde-batch", "name", "Batch / Lot Number") }],
    [-22, { kind: "change", area: "Critical data", action: "added", label: name(m.cdes, "cde-yield", "name", "Production Yield and Scrap Rate") }],
    [-19, { kind: "change", area: "Data quality issues", action: "changed", label: closed?.title ?? "Duplicate customer accounts", detail: "stage: Remediation → Closed" }],
    [-15, { kind: "change", area: "Certified reports", action: "changed", label: "Board KPI pack", detail: "status: not-certified → in-review" }],
    [-12, { kind: "change", area: "Data flows", action: "changed", label: "ERP (finance & orders) → Integration pipelines", detail: "contract" }],
    [-9, { kind: "approval", area: "Documents", action: "approved", label: "Records of processing (GDPR Art. 30) export", detail: "version 2026-Q3" }],
    [-6, { kind: "change", area: "Retention schedule", action: "added", label: "Production batch records" }],
    [-4, { kind: "change", area: "Documents", action: "changed", label: "Data classification and handling standard", detail: "status: draft → in-review" }],
    [-2, { kind: "change", area: "AI data rules", action: "changed", label: "Meeting recordings and transcripts", detail: "permission" }],
  ];
  return rows.map(([d, e], i) => ({ id: `au-seed-${i + 1}`, at: at(d, 9 + (i % 7)), version: Math.max(1, m.version - rows.length + i), ...e }));
}

/** The previous steering committee's close, so the steering report can show what moved since. */
/**
 * The demo's closed periods: two earlier committees a month apart and last week's, so the cost trend has a history.
 * Earlier closes carry a higher exposure and a lower health score; their details mirror the latest close.
 */
/** A small stable number per id, so the demo history differs per element but never changes between loads. */
const seedHash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
const clampPct = (v: number) => Math.max(0, Math.min(100, Math.round(v * 10) / 10));
/**
 * Quality per critical data element at a close `back` closes ago: most elements were a little worse earlier,
 * about one in four was better and slipped since, and a few did not move.
 */
export function seedCdeQuality(now: Record<string, number> | undefined, back: number): Record<string, number> | undefined {
  if (!now) return now;
  return Object.fromEntries(Object.entries(now).map(([id, q]) => {
    const h = seedHash(id);
    const step = 1 + (h % 4);
    const dir = h % 4 === 0 ? 1 : h % 7 === 0 ? 0 : -1;
    return [id, clampPct(q + dir * step * back)];
  }));
}

export function seedPeriods(m: ModelState): PeriodSnapshot[] {
  const last = seedPeriod(m);
  const earlier = ([[-69, 1.45, 8], [-38, 1.3, 5]] as const).map(([days, f, dh], i): PeriodSnapshot => {
    const when = at(days, 17);
    const label = `Steering committee ${new Date(Date.parse(when)).toLocaleString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`;
    const exposure = last.exposure !== undefined ? { exposure: Math.round((last.exposure / 1.12 * f) / 500) * 500 } : {};
    const back = 3 - i; // closes before now: 3 and 2
    const kpis = Object.fromEntries(m.kpis.map((k) => [k.id, k.history.length > back ? k.history[k.history.length - 1 - back]! : last.kpis[k.id]!]));
    const q = seedCdeQuality(snapshotNow(m, "").cdeQuality, back);
    return { ...last, ...exposure, id: `pd-seed-0${i}`, at: when, label, health: Math.max(0, last.health - dh), kpis, ...(q ? { cdeQuality: q } : {}) };
  });
  return [...earlier, last];
}

export function seedPeriod(m: ModelState): PeriodSnapshot {
  const now = snapshotNow(m, "", at(-7, 17));
  const close = new Date(Date.parse(at(-7, 17)));
  const label = `Steering committee ${close.toLocaleString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`;
  // KPIs one step back in their trend.
  const kpis = Object.fromEntries(m.kpis.map((k) => [k.id, k.history.length > 1 ? k.history[k.history.length - 2]! : now.kpis[k.id]!]));
  // Issues: what is open now and was opened before the close, plus what has been closed since.
  const closeTime = close.getTime();
  const openThen = m.dqIssues.filter((i) => Date.parse(i.opened) <= closeTime && (i.stage !== "Closed" || i.history.some((h) => h.stage === "Closed" && Date.parse(h.at) > closeTime))).map((i) => i.id);
  // Findings: the new registers' gaps were not there yet; two ownership gaps have been fixed since.
  const fresh = new Set(["Certified reports", "Documents"]);
  const fixed = [
    `CDE "${m.cdes.find((c) => c.id === "cde-batch")?.name ?? "Batch / Lot Number"}" has no accountable owner`,
    `CDE "${m.cdes.find((c) => c.id === "cde-yield")?.name ?? "Production Yield and Scrap Rate"}" has no accountable owner`,
  ];
  const then = findWeaknesses(m).filter((w) => !fresh.has(w.category)).map((w) => w.title);
  // Exposure: a little higher a week ago, before two issues moved to validation.
  const exposure = now.exposure !== undefined ? { exposure: Math.round((now.exposure * 1.12) / 500) * 500 } : {};
  const q = seedCdeQuality(now.cdeQuality, 1);
  return { ...now, ...exposure, id: "pd-seed-1", label, kpis, openIssueIds: openThen, health: Math.max(0, now.health - 3), findings: [...then, ...fixed], ...(q ? { cdeQuality: q } : {}) };
}


/**
 * Demo cost-of-failure estimates (EUR per month) for a mid-sized manufacturer. Rough, order-of-magnitude figures an
 * operations or finance lead would sign off: they rank where poor data costs most, they are not accounting numbers.
 */
export const DEMO_ISSUE_COSTS: Record<string, [number, CostDriver]> = {
  "DQ-1041": [18000, "rework"], // order lines repriced by hand, credit notes for wrong invoices
  "DQ-1042": [12500, "late deliveries"], // stock shown as available that is still in transit
  "DQ-1043": [3200, "manual effort"], // duplicate accounts merged by hand, split credit limits
  "DQ-1044": [4500, "manual effort"], // monthly revenue reconciliation between Finance and Sales
  "DQ-1046": [1800, "manual effort"], // segment back-filled before each pricing review
  "DQ-1047": [9000, "scrap"], // over-production planned from out-of-range forecasts
  "DQ-1048": [2500, "rework"], // accruals restated from stale purchase order values
  "DQ-1050": [22000, "late deliveries"], // MRP ordering weeks late: expediting and missed customer dates
  "DQ-1051": [6500, "returns"], // shipments sent to the billing country and returned
  "DQ-1052": [2000, "write-offs"], // provisions booked to the wrong category, written back at audit
};
export const DEMO_RULE_COSTS: Record<string, [number, CostDriver]> = {
  grade_domain: [7500, "scrap"], // material graded off-scale used in production
  data_on_time: [3000, "manual effort"], // month-end figures chased and re-run after the cut-off
  price_populated: [18000, "rework"], // same failure as DQ-1041: counted once, through the issue
  leadtime_unit_valid: [22000, "late deliveries"], // counted through DQ-1050
};

/** Adds the demo estimates to rules and issues that carry none. */
export function applyDemoCosts(m: ModelState): void {
  for (const i of m.dqIssues) {
    const c = DEMO_ISSUE_COSTS[i.id];
    if (c && i.costPerMonth === undefined) { i.costPerMonth = c[0]; i.costDriver = c[1]; }
  }
  for (const r of m.dqRules) {
    const c = DEMO_RULE_COSTS[r.id];
    if (c && r.costPerMonth === undefined) { r.costPerMonth = c[0]; r.costDriver = c[1]; }
  }
}

/**
 * Halvard's control tests: most controls work, and the exceptions match the rest of the demo: the statutory gate let
 * a defect through (DQ-1041), SLA monitoring missed a breach, a board report went out uncertified, disposal evidence
 * is missing, and two reviews (lineage attestation, ownership matrix) are overdue. The AI data rules review is new.
 */
export const DEMO_CONTROL_TESTS: Record<string, [number, ControlResult]> = {
  c1: [-12, "effective"], c2: [-20, "effective"], c3: [-40, "partly effective"], c4: [-230, "effective"], c5: [-9, "effective"],
  c6: [-3, "partly effective"], c7: [-65, "effective"], c8: [-50, "effective"], c9: [-1, "effective"], c10: [-110, "effective"],
  c11: [-30, "effective"], c12: [-6, "partly effective"], c13: [-150, "effective"], c14: [-25, "effective"], c15: [-14, "not effective"],
  c16: [-80, "partly effective"], c17: [-45, "effective"],
};

/** Adds the demo test dates and results to controls that carry none. */
export function applyDemoControlTests(m: Pick<ModelState, "controls">): void {
  for (const c of m.controls) {
    const t = DEMO_CONTROL_TESTS[c.id];
    if (t && c.lastTested === undefined) { c.lastTested = day(t[0]); c.testResult = t[1]; }
  }
}

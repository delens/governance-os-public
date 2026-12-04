import type { AuditEntry, ModelState, PeriodSnapshot } from "../types";
import { newId } from "./ids";
import { kpiCurrent } from "./metrics";
import { findWeaknesses, healthScore } from "./validation";
import { changesSince, summarizeChanges } from "./audit";
import { exposureTotal } from "./cost";

const isOpen = (stage: string) => stage !== "Closed";

/** A snapshot of the numbers the steering report compares period to period. */
export function snapshotNow(m: ModelState, label: string, at = new Date().toISOString()): PeriodSnapshot {
  const exposure = exposureTotal(m);
  const ws = findWeaknesses(m);
  return {
    id: newId("pd"), at, label, health: healthScore(ws),
    kpis: Object.fromEntries(m.kpis.map((k) => [k.id, kpiCurrent(m, k)])),
    openIssueIds: m.dqIssues.filter((i) => isOpen(i.stage)).map((i) => i.id),
    findings: ws.map((w) => w.title),
    ...(exposure !== undefined ? { exposure } : {}),
  };
}

export const lastPeriod = (m: ModelState): PeriodSnapshot | undefined => (m.periods ?? []).at(-1);

/** Closes the period in place: stores the snapshot and writes a change-log line. */
export function closePeriodInPlace(m: ModelState, label: string, at = new Date().toISOString()): PeriodSnapshot {
  const snap = snapshotNow(m, label, at);
  m.periods = [...(m.periods ?? []), snap].slice(-24);
  const entry: AuditEntry = { id: newId("au"), at, version: m.version, kind: "period-close", area: "Steering report", action: "closed period", label };
  m.auditLog = [...(m.auditLog ?? []), entry];
  return snap;
}

export interface KpiMove { id: string; name: string; unit: string; before: number; now: number; better: boolean | null }
export interface SincePeriod {
  since: PeriodSnapshot;
  health: { before: number; now: number };
  kpis: KpiMove[];
  issuesOpened: { id: string; title: string }[];
  issuesClosed: { id: string; title: string }[];
  findingsFixed: string[];
  findingsNew: string[];
  exposure?: { before: number; now: number };
  changes: ReturnType<typeof summarizeChanges>;
}

/** What moved since the last period close. Undefined when no period has been closed yet. */
export function sinceLastPeriod(m: ModelState): SincePeriod | undefined {
  const s = lastPeriod(m);
  if (!s) return undefined;
  const exposureNow = exposureTotal(m);
  const kpis: KpiMove[] = m.kpis.filter((k) => k.id in s.kpis).map((k) => {
    const before = s.kpis[k.id]!;
    const now = kpiCurrent(m, k);
    const better = now === before ? null : k.direction === "higher" ? now > before : now < before;
    return { id: k.id, name: k.name, unit: k.unit, before, now, better };
  }).filter((k) => k.better !== null);
  const wasOpen = new Set(s.openIssueIds);
  const ws = findWeaknesses(m);
  const findingsNow = new Set(ws.map((w) => w.title));
  const findingsThen = new Set(s.findings);
  return {
    since: s,
    health: { before: s.health, now: healthScore(ws) },
    kpis,
    issuesOpened: m.dqIssues.filter((i) => isOpen(i.stage) && !wasOpen.has(i.id)).map((i) => ({ id: i.id, title: i.title })),
    issuesClosed: m.dqIssues.filter((i) => !isOpen(i.stage) && wasOpen.has(i.id)).map((i) => ({ id: i.id, title: i.title })),
    findingsFixed: s.findings.filter((t) => !findingsNow.has(t)),
    findingsNew: [...findingsNow].filter((t) => !findingsThen.has(t)),
    ...(s.exposure !== undefined && exposureNow !== undefined ? { exposure: { before: s.exposure, now: exposureNow } } : {}),
    changes: summarizeChanges(changesSince(m, s.at)),
  };
}

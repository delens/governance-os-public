import type { CostDriver, ModelState, Currency } from "../types";
import { businessRules, effectivePassRate } from "./dq";

export interface ExposureItem { kind: "issue" | "rule"; id: string; label: string; driver: CostDriver | "unspecified"; cost: number }
export interface Exposure { total: number; items: ExposureItem[]; byDriver: { driver: CostDriver | "unspecified"; cost: number; count: number }[] }

const isOpen = (stage: string) => stage !== "Closed";
const cost = (n: number | undefined): number => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

/** True when any business rule or issue carries a cost estimate. */
export const hasCostEstimates = (m: ModelState): boolean =>
  m.dqRules.some((r) => cost(r.costPerMonth) > 0) || m.dqIssues.some((i) => cost(i.costPerMonth) > 0);

/**
 * Estimated monthly cost of poor data quality: every open issue's estimate, plus every business rule below its
 * minimum that has no open issue linked to it (a rule with an open issue is already counted through the issue).
 */
export function dqExposure(m: ModelState): Exposure {
  const items: ExposureItem[] = [];
  const open = m.dqIssues.filter((i) => isOpen(i.stage));
  for (const i of open) {
    const c = cost(i.costPerMonth);
    if (c) items.push({ kind: "issue", id: i.id, label: `${i.id} ${i.title}`, driver: i.costDriver ?? "unspecified", cost: c });
  }
  const covered = new Set(open.flatMap((i) => i.ruleIds ?? []));
  for (const r of businessRules(m)) {
    const c = cost(r.costPerMonth);
    if (!c || covered.has(r.id) || effectivePassRate(m, r) >= r.threshold) continue;
    items.push({ kind: "rule", id: r.id, label: r.name, driver: r.costDriver ?? "unspecified", cost: c });
  }
  items.sort((a, b) => b.cost - a.cost);
  const drivers = new Map<ExposureItem["driver"], { cost: number; count: number }>();
  for (const it of items) {
    const d = drivers.get(it.driver) ?? { cost: 0, count: 0 };
    drivers.set(it.driver, { cost: d.cost + it.cost, count: d.count + 1 });
  }
  return {
    total: items.reduce((a, it) => a + it.cost, 0),
    items,
    byDriver: [...drivers].map(([driver, v]) => ({ driver, ...v })).sort((a, b) => b.cost - a.cost),
  };
}

/** Exposure for period snapshots: undefined when nothing carries an estimate. */
export const exposureTotal = (m: ModelState): number | undefined => (hasCostEstimates(m) ? dqExposure(m).total : undefined);

/** Money in the model's currency (EUR when not set), whole units. Amounts are never converted: they are entered in this currency. */
export const formatEur = (n: number, currency: Currency = "EUR"): string => new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
/** The currency amounts are shown in. The demo's figures were entered in euros, so the demo always shows euros. */
export const modelCurrency = (m: Pick<ModelState, "currency" | "kind">): Currency => (m.kind === "own" ? m.currency ?? "EUR" : "EUR");
export const formatMoney = (m: Pick<ModelState, "currency" | "kind">, n: number): string => formatEur(n, modelCurrency(m));
/** A one-line reminder for a model whose amounts are in a currency other than euros: they are shown as entered. */
export const currencyNote = (m: Pick<ModelState, "currency" | "kind">): string | null => {
  const c = modelCurrency(m);
  return c === "EUR" ? null : `Amounts in ${c} as entered. Nothing is converted.`;
};
/** The short sign shown next to a cost field. */
export const currencySign = (c: Currency = "EUR"): string => new Intl.NumberFormat("en-GB", { style: "currency", currency: c }).formatToParts(0).find((x) => x.type === "currency")?.value ?? c;

export interface CostValue { costPerMonth?: number | undefined; costDriver?: CostDriver | undefined }

/** Applies a cost edit to a rule or issue: an empty or zero amount clears the estimate. */
export function applyCost<T extends CostValue>(t: T, patch: { amount?: string; driver?: CostDriver }): void {
  if (patch.amount !== undefined) {
    const n = Math.round(Number(patch.amount));
    if (Number.isFinite(n) && n > 0) t.costPerMonth = Math.min(n, 100_000_000);
    else { delete t.costPerMonth; delete t.costDriver; }
  }
  if (patch.driver !== undefined) t.costDriver = patch.driver;
}

export interface ExposurePoint { month: string; label: string; exposure: number; current: boolean }

const monthLabel = (iso: string) => new Date(`${iso}-01T00:00:00Z`).toLocaleString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Monthly exposure history from closed periods: the last close of each month that carried an estimate, oldest
 * first (up to 12), followed by today's figure. Empty when nothing carries an estimate.
 */
export function exposureTrend(m: ModelState): ExposurePoint[] {
  const byMonth = new Map<string, number>();
  for (const p of [...(m.periods ?? [])].sort((a, b) => a.at.localeCompare(b.at))) {
    if (typeof p.exposure === "number" && Number.isFinite(p.exposure)) byMonth.set(p.at.slice(0, 7), p.exposure);
  }
  const points: ExposurePoint[] = [...byMonth].slice(-12).map(([month, exposure]) => ({ month, label: monthLabel(month), exposure, current: false }));
  const now = exposureTotal(m);
  if (now !== undefined) points.push({ month: new Date().toISOString().slice(0, 7), label: "Now", exposure: now, current: true });
  return points.length > 1 || now !== undefined ? points : [];
}

export interface OwnerExposure { ownerRoleId: string | null; owner: string; cost: number; count: number }

/**
 * Exposure per accountable owner: an issue's owner (or its CDE's owner), a rule's owner (or its first CDE's owner).
 * Items without any owner are grouped as "No owner".
 */
/** Who answers for one cost item: the issue's owner (or its CDE's owner), the rule's owner (or its first CDE's owner). */
export function exposureOwnerOf(m: ModelState, it: ExposureItem): string | null {
  const cdeOwner = (id: string | undefined) => (id ? m.cdes.find((c) => c.id === id)?.ownerRoleId ?? null : null);
  if (it.kind === "issue") {
    const i = m.dqIssues.find((x) => x.id === it.id);
    return i?.ownerRoleId ?? cdeOwner(i?.cdeId);
  }
  const r = m.dqRules.find((x) => x.id === it.id);
  return r?.ownerRoleId ?? cdeOwner(r?.links[0]?.cdeId);
}

export function exposureByOwner(m: ModelState, e: Exposure = dqExposure(m)): OwnerExposure[] {
  const owners = new Map<string | null, { cost: number; count: number }>();
  for (const it of e.items) {
    const owner = exposureOwnerOf(m, it);
    const o = owners.get(owner) ?? { cost: 0, count: 0 };
    owners.set(owner, { cost: o.cost + it.cost, count: o.count + 1 });
  }
  return [...owners]
    .map(([ownerRoleId, v]) => ({ ownerRoleId, owner: ownerRoleId ? m.roles.find((r) => r.id === ownerRoleId)?.name ?? ownerRoleId : "No owner", ...v }))
    .sort((a, b) => b.cost - a.cost);
}

/**
 * The demo's health line says its numbers are "typical for a mid-sized manufacturer a year or two into governance".
 * That is only true for the demo as shipped (plus small edits), not after a bulk import or for the completed example.
 */
import type { ModelState } from "../types";

/** Shipped Halvard demo: 30 critical data elements, 16 terms, 50 findings (including the one AI rule left without data-element links and the one tool without a signed data processing agreement, on purpose) (a test keeps these in step with the seed). */
export const DEMO_SHIPPED = { cdes: 30, terms: 16, findings: 50 } as const;
/** Room for a few hand edits before the comparison stops being fair. */
const SLACK = 5;

export function atDemoSize(m: ModelState, findings: number): boolean {
  return m.cdes.length <= DEMO_SHIPPED.cdes + SLACK
    && m.terms.length <= DEMO_SHIPPED.terms + SLACK
    && findings > 0
    && findings <= DEMO_SHIPPED.findings * 2;
}

import { describe, expect, it } from "vitest";
import { previewSheet, reviewDueFor } from "@/domain/engine/sheet-import";
import { termOverdue } from "@/domain/engine/knowledge";
import { findWeaknesses } from "@/domain/engine/validation";
import { createBlankModel } from "@/domain/seed";
import type { GlossaryTerm } from "@/domain/types";

describe("round 11a: imported terms are not born overdue", () => {
  const now = new Date("2026-12-04T05:00:00Z");
  it("an Approved term without a review date is due in a year; others today", () => {
    const warn: string[] = [];
    expect(reviewDueFor("", "Approved", now, (s) => warn.push(s))).toBe("2027-12-04");
    expect(reviewDueFor("", "Draft", now, (s) => warn.push(s))).toBe("2026-12-04");
    expect(reviewDueFor("2027-03-31", "Approved", now, (s) => warn.push(s))).toBe("2027-03-31");
    expect(reviewDueFor("31.03.2027", "Approved", now, (s) => warn.push(s))).toBe("2027-03-31");
    expect(warn).toEqual([]);
    expect(reviewDueFor("soon", "Approved", now, (s) => warn.push(s))).toBe("2027-12-04");
    expect(warn[0]).toMatch(/not a date/);
  });
  it("300 approved imports add no 'past its review date' findings, but a past date in the sheet still does", () => {
    const m = createBlankModel();
    const rows = Array.from({ length: 300 }, (_, i) => `Term ${i + 1},Meaning ${i + 1},Sales,,Approved,${i === 0 ? "2025-01-31" : ""}`);
    const p = previewSheet(m, "terms", `Name,Definition,Domain,Owner,Status,Review due\n${rows.join("\n")}\n`, "Sales", now);
    m.terms.push(...(p.items as GlossaryTerm[]));
    expect(m.terms.filter((t) => termOverdue(t, now.getTime()))).toHaveLength(1);
    expect(findWeaknesses(m, now.getTime()).filter((w) => w.title.includes("past its review date"))).toHaveLength(1);
  });
});

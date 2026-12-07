import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { buildReport } from "@/domain/engine/report";
import { dayPassed, issuesPastDeadline, todayIso } from "@/domain/engine/day";
import { documentReviewOverdue } from "@/domain/engine/documents";
import { termOverdue } from "@/domain/engine/knowledge";
import { termReviewOverdue } from "@/domain/engine/structured";
import { codeListOverdue, exceptionChecks, recertificationOverdue } from "@/domain/engine/registers";
import { fmtDay } from "@/lib/dates";
import type { CodeList, DocumentRecord, GlossaryTerm, PolicyException, ReportAsset } from "@/domain/types";

// Built from local calendar parts, so the tests mean the same thing in every time zone.
const at = (d: number, h = 12) => new Date(2026, 11, d, h, 0, 0).getTime();
const NOON_7 = at(7);

describe("review D: a date is late only once its day has passed", () => {
  it("todayIso is the viewer's local day", () => {
    expect(todayIso(at(7, 0))).toBe("2026-12-07");
    expect(todayIso(at(7, 23))).toBe("2026-12-07");
  });
  it("due today is still on time, due yesterday is late, in every time zone", () => {
    for (const hour of [0, 6, 12, 18, 23]) {
      expect(dayPassed("2026-12-07", at(7, hour))).toBe(false);
      expect(dayPassed("2026-12-06", at(7, hour))).toBe(true);
      expect(dayPassed("2026-12-08", at(7, hour))).toBe(false);
    }
    expect(dayPassed("2026-12-07", at(8, 0))).toBe(true);
  });
  it("empty and unreadable values are never late", () => {
    expect(dayPassed("", NOON_7)).toBe(false);
    expect(dayPassed("soon", NOON_7)).toBe(false);
  });
  it("documents, terms, code lists, certifications and exceptions all agree on the same boundary", () => {
    const doc = { status: "approved", reviewDue: "2026-12-07" } as DocumentRecord;
    const term = { status: "Approved", reviewDue: "2026-12-07" } as GlossaryTerm;
    const list = { reviewDue: "2026-12-07" } as CodeList;
    const rep = { status: "certified", recertifyDue: "2026-12-07" } as ReportAsset;
    const exc = { status: "approved", expiresOn: "2026-12-07", approverRoleId: "r", requestedOn: "2026-12-01" } as PolicyException;
    for (const [now, late] of [[at(7, 0), false], [at(7, 23), false], [at(8, 0), true]] as const) {
      expect(documentReviewOverdue(doc, now)).toBe(late);
      expect(termOverdue(term, now)).toBe(late);
      expect(termReviewOverdue("2026-12-07", now)).toBe(late);
      expect(codeListOverdue(list, now)).toBe(late);
      expect(recertificationOverdue(rep, now)).toBe(late);
      expect(exceptionChecks(exc, now).includes("expired")).toBe(late);
    }
  });
  it("a date with no time is shown as written, whatever the viewer's time zone", () => {
    expect(fmtDay("2026-12-05")).toBe("2026-12-05");
    expect(fmtDay("garbage")).toBe("—");
  });
});

describe("review D: one count of open issues and of overdue ones", () => {
  for (const [name, m] of [["Halvard", createSeed()], ["Nordvik", buildNordvik(createBlankModel())], ["blank", createBlankModel()]] as const) {
    it(`${name}: overview, pack and report show the same open-issue count`, () => {
      const open = m.dqIssues.filter((i) => i.stage !== "Closed").length;
      expect(buildReport(m).summary.openIssues).toBe(open);
      expect(buildReport(m).issues).toHaveLength(open);
    });
  }
  it("the overview and the report use the same 'past the deadline' function", () => {
    expect(readFileSync("src/routes/overview.tsx", "utf8")).toContain("issuesPastDeadline(m)");
    expect(readFileSync("src/routes/report.tsx", "utf8")).toContain("issuesPastDeadline(m)");
    const m = createSeed();
    expect(issuesPastDeadline(m, at(7))).toBe(m.dqIssues.filter((i) => i.stage !== "Closed" && dayPassed(i.slaDue, at(7))).length);
  });
});

describe("review D: the two plan and question modules no longer share a name", () => {
  it("the 90-day plan module is called ninety-day-plan", () => {
    expect(() => readFileSync("src/domain/engine/ninety-day-plan.ts", "utf8")).not.toThrow();
    expect(() => readFileSync("src/domain/engine/diagnostic.ts", "utf8")).toThrow();
  });
});

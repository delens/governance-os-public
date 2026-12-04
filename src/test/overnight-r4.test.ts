import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION, createBlankModel, createSeed, upgradeModel } from "../domain/seed";
import { buildNordvik } from "../domain/examples/nordvik";
import { findWeaknesses } from "../domain/engine/validation";
import { AUDIT_CAP, appendAudit, changesSince, diffModels, summarizeChanges } from "../domain/engine/audit";
import { documentWeaknesses } from "../domain/engine/documents";
import { closePeriodInPlace, sinceLastPeriod } from "../domain/engine/periods";
import { buildReport } from "../domain/engine/report";
import { buildBlueprint } from "../domain/engine/blueprint";
import { useGov } from "../store/model";
import type { ModelState } from "../domain/types";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("change log", () => {
  it("records added, changed and removed items by name, with a stage detail for issues", () => {
    const a = createSeed();
    const b = structuredClone(a);
    b.version += 1;
    b.dqRules.push({ ...b.dqRules[0]!, id: "r-new", name: "New rule" });
    const issue = b.dqIssues.find((i) => i.stage === "Triage")!;
    issue.stage = "Assigned";
    b.terms = b.terms.slice(1);
    const log = diffModels(a, b, "2026-12-04T01:00:00.000Z");
    expect(log).toEqual(expect.arrayContaining([
      expect.objectContaining({ area: "Business rules", action: "added", label: "New rule" }),
      expect.objectContaining({ area: "Data quality issues", action: "changed", label: issue.title, detail: "stage: Triage → Assigned" }),
      expect.objectContaining({ area: "Glossary", action: "removed", label: a.terms[0]!.name }),
    ]));
    expect(log.every((e) => e.version === b.version && e.at === "2026-12-04T01:00:00.000Z")).toBe(true);
  });
  it("approving a document is logged as an approval", () => {
    const a = createSeed();
    const b = structuredClone(a);
    b.documents!.find((d) => d.id === "doc-class-std")!.status = "approved";
    expect(diffModels(a, b)).toEqual([expect.objectContaining({ kind: "approval", area: "Documents", action: "approved", label: "Data classification and handling standard" })]);
  });
  it("lineage recalculation alone is not a change", () => {
    const a = createSeed();
    const b = structuredClone(a);
    b.cdes[0]!.lineageCoverage = 1;
    expect(diffModels(a, b)).toEqual([]);
  });
  it("every store edit writes to the log, and the log is capped", () => {
    useGov.getState().importModel(createSeed());
    const n = useGov.getState().model.auditLog!.length;
    useGov.getState().edit((m) => { m.orgName = "Halvard Group plc"; });
    const log = useGov.getState().model.auditLog!;
    expect(log.length).toBe(n + 1);
    expect(log.at(-1)).toMatchObject({ area: "Company", action: "changed" });
    const m = createSeed();
    appendAudit(m, Array.from({ length: AUDIT_CAP + 50 }, (_, i) => ({ id: `x${i}`, at: "2026-12-04T00:00:00.000Z", version: 1, kind: "change" as const, area: "Roles", action: "changed" as const, label: `r${i}` })));
    expect(m.auditLog!.length).toBe(AUDIT_CAP);
    expect(m.auditLog!.at(-1)!.label).toBe(`r${AUDIT_CAP + 49}`);
  });
  it("'what changed since' filters by date, newest first, and summarises", () => {
    const m = createSeed();
    const all = changesSince(m, "2000-01-01");
    expect(all.length).toBe(m.auditLog!.length);
    expect(all[0]!.at >= all.at(-1)!.at).toBe(true);
    const week = changesSince(m, new Date(Date.now() - 7 * 86400000).toISOString());
    expect(week.length).toBeLessThan(all.length);
    expect(summarizeChanges(all).approvals).toBeGreaterThan(0);
  });
});

describe("documents and records register", () => {
  const m = createSeed();
  it("the demo has eight documents with the planted gaps", () => {
    expect(m.documents).toHaveLength(8);
    const titles = documentWeaknesses(m).map((w) => w.title);
    expect(titles).toEqual(expect.arrayContaining([
      'Standard "Data quality standard" is past its review date',
      'Standard "Data classification and handling standard" is not approved yet',
      'Procedure "Master data change procedure" has no named owner',
      'Procedure "Data issue management procedure" is approved by its own owner',
    ]));
    expect(findWeaknesses(m).some((w) => w.category === "Documents")).toBe(true);
  });
  it("Nordvik's documents are clean; a blank model has none", () => {
    const n = buildNordvik(createBlankModel());
    expect(n.documents!.length).toBeGreaterThan(0);
    expect(documentWeaknesses(n)).toEqual([]);
    expect(createBlankModel().documents).toEqual([]);
  });
  it("is in the report, the blueprint and the registers page", () => {
    expect(buildReport(m).registers.some((r) => r.register === "Documents")).toBe(true);
    expect(buildBlueprint(m).sections.find((s) => s.id === "registers")!.md).toContain("### Documents and records");
    const page = src("src/routes/registers.tsx");
    expect(page).toContain('<TabsContent value="documents">');
    expect(page).toContain('<TabsContent value="changes">');
  });
});

describe("since last period", () => {
  it("the demo compares with last week's steering committee", () => {
    const s = sinceLastPeriod(createSeed())!;
    expect(s.since.label).toMatch(/^Steering committee /);
    expect(s.kpis.length).toBeGreaterThan(0);
    expect(s.issuesOpened.length).toBeGreaterThan(0);
    expect(s.findingsFixed.length).toBe(2);
    expect(s.health.now).toBeGreaterThan(s.health.before);
  });
  it("closing a period resets the comparison and writes a log line", () => {
    const m = createSeed();
    closePeriodInPlace(m, "Steering committee test");
    const s = sinceLastPeriod(m)!;
    expect(s.since.label).toBe("Steering committee test");
    expect(s.kpis).toEqual([]);
    expect(s.issuesOpened).toEqual([]);
    expect(s.findingsFixed).toEqual([]);
    expect(m.auditLog!.at(-1)).toMatchObject({ kind: "period-close", action: "closed period" });
  });
  it("the store's closePeriod bumps the version", () => {
    useGov.getState().importModel(createSeed());
    const v = useGov.getState().model.version;
    useGov.getState().closePeriod("Close");
    expect(useGov.getState().model.version).toBe(v + 1);
    expect(useGov.getState().model.periods!.at(-1)!.label).toBe("Close");
  });
  it("no period yet: the report says so", () => {
    expect(buildReport(createBlankModel()).sincePeriod).toBeUndefined();
    expect(src("src/routes/report.tsx")).toContain('title="Since last period"');
  });
});

describe("saved models", () => {
  it("a saved demo gets documents, a change log and last period; an own model does not", () => {
    const strip = (x: ModelState) => { const { documents: _d, auditLog: _a, periods: _p, ...rest } = x; return { ...rest, schemaVersion: SCHEMA_VERSION } as ModelState; };
    const up = upgradeModel(strip(createSeed()));
    expect(up.documents).toHaveLength(8);
    expect(up.auditLog!.length).toBeGreaterThan(0);
    expect(up.periods).toHaveLength(3);
    const own = upgradeModel({ ...strip(createSeed()), kind: "own" } as ModelState);
    expect(own.documents).toBeUndefined();
  });
});

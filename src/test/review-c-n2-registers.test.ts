import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { codeListGaps, documentGaps, exceptionGaps, flowContractGaps, masterGaps, recordGaps, registerGapCounts, registerSummary, reportGaps, retentionGaps, type RegisterId } from "@/domain/engine/register-gaps";
import { codeLists, emptyContract, masterEntities, newPolicyException, processingActivities, reportAssets, retentionRules } from "@/domain/engine/registers";
import { documents } from "@/domain/engine/documents";
import { findWeaknesses, healthScore } from "@/domain/engine/validation";
import { buildBlueprint } from "@/domain/engine/blueprint";
import type { ModelState } from "@/domain/types";

const ROW: Record<string, RegisterId> = {
  "Master data": "master", "Reference code lists": "reference", "Processing records (GDPR Art. 30)": "processing", "Retention schedule": "retention",
  "Certified reports": "reports", Documents: "documents", "Data contracts": "contracts", "Policy exceptions": "exceptions", "NIS2 incidents": "incidents",
};

/** For each register, the entries whose card shows at least one gap, by name. */
function namesWithGaps(m: ModelState): Record<string, Set<string>> {
  const s = (xs: string[]) => new Set(xs);
  return {
    "Master data": s(masterEntities(m).filter((e) => masterGaps(m, e).length).map((e) => e.name)),
    "Reference data": s(codeLists(m).filter((c) => codeListGaps(m, c).length).map((c) => c.name)),
    "Personal data": s([...processingActivities(m).filter((a) => recordGaps(a).length).map((a) => a.name), ...(m.systems ?? []).map((x) => x.name)]),
    Retention: s([...retentionRules(m).filter((r) => retentionGaps(m, r).length).map((r) => r.recordClass), ...(m.systems ?? []).map((x) => x.name)]),
    "Certified reports": s(reportAssets(m).filter((r) => reportGaps(m, r).length).map((r) => r.name)),
    Documents: s(documents(m).filter((d) => documentGaps(m, d).length).map((d) => d.title)),
  };
}

describe.each([["Halvard", () => createSeed()], ["Nordvik", () => buildNordvik(createBlankModel())], ["blank", () => createBlankModel()]] as const)("%s registers", (_n, make) => {
  it("report, blueprint and the Registers tabs count the same open gaps", () => {
    const m = make();
    const g = registerGapCounts(m);
    for (const row of registerSummary(m)) {
      const id = ROW[row.register];
      if (id) expect([row.register, row.openGaps]).toEqual([row.register, g[id]]);
    }
    expect(registerSummary(m).map((r) => r.register)).toContain("Policy exceptions");
  });
  it("every entry Review raises a finding on shows a gap on its card", () => {
    const m = make();
    const named = namesWithGaps(m);
    for (const w of findWeaknesses(m)) {
      const set = named[w.category];
      const name = /"([^"]+)"/.exec(w.title)?.[1];
      if (!set || !name) continue;
      expect([w.category, name, set.has(name)]).toEqual([w.category, name, true]);
    }
  });
});

describe("Halvard counts after one set of checks", () => {
  it("matches the agreed numbers; health 39 (from review C D2)", () => {
    const m = createSeed();
    expect(registerGapCounts(m)).toEqual({ master: 3, reference: 1, contracts: 13, processing: 1, retention: 1, exceptions: 2, documents: 2, reports: 2, incidents: 0 });
    const ws = findWeaknesses(m);
    expect(healthScore(ws)).toBe(39);
  });
  it("policy exceptions are counted in the registers but stay out of health", () => {
    const m = createSeed();
    const before = healthScore(findWeaknesses(m));
    const e = { ...newPolicyException(m), title: "Old exception", policy: "Retention schedule", reason: "Migration", requesterRoleId: m.roles[0]!.id, approverRoleId: m.roles[1]!.id, status: "approved" as const, requestedOn: "2025-01-01", expiresOn: "2025-06-01" };
    m.policyExceptions = [...(m.policyExceptions ?? []), e];
    expect(registerGapCounts(m).exceptions).toBe(3);
    expect(exceptionGaps(e).join(" ")).toMatch(/past its end date/);
    expect(healthScore(findWeaknesses(m))).toBe(before);
  });
  it("the blueprint lists policy exceptions in section 16", () => {
    const md = buildBlueprint(createSeed()).sections.find((s) => s.id === "registers")!.md;
    expect(md).toContain("| Policy exceptions | 3 |");
    expect(md).toContain("### Policy exceptions");
  });
});

describe("single checks", () => {
  it("a draft contract on a critical flow is still an open gap", () => {
    expect(flowContractGaps({ ...emptyContract(), status: "draft" }, true)).toEqual(["agreement on the draft contract for this critical flow"]);
    expect(flowContractGaps(undefined, true)).toEqual(["a contract for this critical flow"]);
    expect(flowContractGaps({ ...emptyContract(), status: "draft" }, false)).toEqual([]);
  });
  it("an Art. 30 record without recipients, or with a DPIA still needed, is incomplete", () => {
    const a = { ...processingActivities(createSeed())[0]! };
    expect(recordGaps(a)).toEqual([]);
    expect(recordGaps({ ...a, recipients: " " })).toContain("who receives it");
    expect(recordGaps({ ...a, dpia: "needed" })).toContain("the DPIA it needs");
    const ws = (x: typeof a) => { const m = createSeed(); m.processingActivities = [x]; return findWeaknesses(m).filter((w) => w.title.includes(x.name)).map((w) => w.evidence).join(" "); };
    expect(ws({ ...a, recipients: "" })).toMatch(/recipients/);
  });
});

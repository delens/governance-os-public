import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed, upgradeModel } from "@/domain/seed";
import { PRACTICE_ACTIVITIES } from "@/domain/practice";
import { ALL_ARTEFACTS } from "@/domain/knowledge";
import { guideFor } from "@/domain/item-guides";
import { activityPct } from "@/domain/engine/practice";
import { areaScores, missionCoverage } from "@/domain/engine/knowledge";
import { kpiCurrent } from "@/domain/engine/metrics";
import {
  approveWithFirstReviewer, artefactApprovedWithoutEvidence, deliverFully, deliveryState, effectiveActivity, effectiveArtefact, isDelivered,
  recordOptions, requestActivityStatus, requestArtefactStatus, setCriterion, setEvidence, unverifiedCounts, validateEvidence,
} from "@/domain/engine/delivery";
import type { ModelState } from "@/domain/types";

const own = (): ModelState => { const m = createBlankModel(); m.kind = "own"; return m; };

describe("evidence validation", () => {
  const m = createSeed();
  it("asks for something when nothing is linked", () => {
    expect(validateEvidence(m, null)).toMatch(/nothing linked/i);
  });
  it("accepts a real record and rejects a missing one", () => {
    const kpi = recordOptions(m, "kpi")[0]!;
    expect(validateEvidence(m, { kind: "kpi", ref: kpi.id })).toBeNull();
    expect(validateEvidence(m, { kind: "kpi", ref: "nope" })).toMatch(/no longer exists/i);
    expect(validateEvidence(m, { kind: "kpi", ref: "" })).toMatch(/choose a record/i);
  });
  it("accepts only full web addresses", () => {
    expect(validateEvidence(m, { kind: "url", ref: "https://example.com/policy.pdf" })).toBeNull();
    expect(validateEvidence(m, { kind: "url", ref: "example.com/policy" })).toMatch(/https/);
    expect(validateEvidence(m, { kind: "url", ref: "javascript:alert(1)" })).not.toBeNull();
    expect(validateEvidence(m, { kind: "url", ref: "https://localhost" })).not.toBeNull();
    expect(validateEvidence(m, { kind: "url", ref: `https://example.com/${"a".repeat(600)}` })).toMatch(/too long/i);
  });
  it("requires a note that says something, within a limit", () => {
    expect(validateEvidence(m, { kind: "note", ref: "done" })).toMatch(/at least/i);
    expect(validateEvidence(m, { kind: "note", ref: "   short   " })).toMatch(/at least/i);
    expect(validateEvidence(m, { kind: "note", ref: "Approved at the March council meeting." })).toBeNull();
    expect(validateEvidence(m, { kind: "note", ref: "x".repeat(400) })).toMatch(/under/i);
  });
});

describe("delivery state", () => {
  it("counts ticked points and valid evidence and is verified only when both are complete", () => {
    const m = own();
    const g = guideFor("dq-a1")!;
    expect(deliveryState(m, "dq-a1")).toMatchObject({ criteriaDone: 0, criteriaTotal: g.done.length, evidenceDone: 0, evidenceTotal: g.deliverables.length, verified: false });
    setCriterion(m, "dq-a1", 0, true);
    setCriterion(m, "dq-a1", 1, true);
    setCriterion(m, "dq-a1", 2, true);
    expect(deliveryState(m, "dq-a1").verified).toBe(false);
    setEvidence(m, "dq-a1", 0, { kind: "note", ref: "Quality standard v1 filed in the data office folder." });
    expect(deliveryState(m, "dq-a1")).toMatchObject({ criteriaDone: 3, evidenceDone: 1, verified: false });
    setEvidence(m, "dq-a1", 1, { kind: "note", ref: "Rules are listed in the DQ rule inventory." });
    setEvidence(m, "dq-a1", 2, { kind: "note", ref: "Owners agreed by email on the thresholds." });
    expect(isDelivered(m, "dq-a1")).toBe(true);
  });
  it("ignores stale points and evidence that no longer resolves", () => {
    const m = own();
    m.delivery!["dq-a1"] = { criteria: [0, 1, 2, 99], evidence: { "0": { kind: "kpi", ref: "gone" } } };
    expect(deliveryState(m, "dq-a1").criteriaDone).toBe(3);
    expect(deliveryState(m, "dq-a1").evidenceDone).toBe(0);
  });
  it("treats items without a delivery check as verified", () => {
    expect(isDelivered(own(), "not-an-item")).toBe(true);
    expect(isDelivered(own(), "dq-t1")).toBe(true);
  });
});

describe("done and approved are gated by delivery", () => {
  it("refuses Done without delivery, keeps the item in progress, and explains what is missing", () => {
    const m = own();
    const res = requestActivityStatus(m, "dq-a1", "done");
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/done-when points \(0\/3\)/);
    expect(res.reason).toMatch(/evidence \(0\/3\)/);
    expect(m.activityStatus["dq-a1"]).toBe("in_progress");
  });
  it("allows Done once delivered, and drops back to In progress when evidence is removed", () => {
    const m = own();
    deliverFully(m, "dq-a1");
    expect(requestActivityStatus(m, "dq-a1", "done").ok).toBe(true);
    expect(m.activityStatus["dq-a1"]).toBe("done");
    setEvidence(m, "dq-a1", 1, null);
    expect(m.activityStatus["dq-a1"]).toBe("in_progress");
    setEvidence(m, "dq-a1", 1, { kind: "note", ref: "Rules are listed in the DQ rule inventory." });
    expect(m.activityStatus["dq-a1"]).toBe("in_progress");
  });
  it("drops back when a point is unticked", () => {
    const m = own();
    deliverFully(m, "dq-a2");
    requestActivityStatus(m, "dq-a2", "done");
    setCriterion(m, "dq-a2", 0, false);
    expect(m.activityStatus["dq-a2"]).toBe("in_progress");
  });
  it("lets a person step back to Not started or In progress at any time", () => {
    const m = own();
    expect(requestActivityStatus(m, "dq-a1", "in_progress").ok).toBe(true);
    expect(requestActivityStatus(m, "dq-a1", "not_started").ok).toBe(true);
  });
  it("applies the same rule to outputs: Approved needs delivery, otherwise Draft", () => {
    const m = own();
    const res = requestArtefactStatus(m, "dq-rules", "Approved");
    expect(res.ok).toBe(false);
    expect(m.artefacts["dq-rules"]).toBe("Draft");
    deliverFully(m, "dq-rules");
    expect(requestArtefactStatus(m, "dq-rules", "Approved").ok).toBe(true);
    setCriterion(m, "dq-rules", 0, false);
    expect(m.artefacts["dq-rules"]).toBe("Draft");
  });
});

describe("coverage counts only evidenced items", () => {
  it("scores Done without evidence as in progress, and Approved without evidence as draft", () => {
    const m = own();
    m.activityStatus["dq-a1"] = "done";
    m.artefacts["dq-rules"] = "Approved";
    expect(effectiveActivity(m, "dq-a1")).toBe("done_unverified");
    expect(effectiveArtefact(m, "dq-rules")).toBe("Draft");
    expect(artefactApprovedWithoutEvidence(m, "dq-rules")).toBe(true);
    const unverified = activityPct(m, "trust");
    const withEvidence = structuredClone(m);
    deliverFully(withEvidence, "dq-a1");
    deliverFully(withEvidence, "dq-rules");
    // Full evidence puts it in front of a reviewer; it counts as done only once approved.
    expect(effectiveActivity(withEvidence, "dq-a1")).toBe("awaiting_review");
    withEvidence.roles.push({ id: "r-reviewer", name: "Head of Data Governance", bodyId: withEvidence.bodies[0]?.id ?? "b", holder: "Ana Ruiz", capacity: 50 });
    expect(approveWithFirstReviewer(withEvidence, "dq-a1").ok).toBe(true);
    expect(approveWithFirstReviewer(withEvidence, "dq-rules").ok).toBe(true);
    expect(effectiveActivity(withEvidence, "dq-a1")).toBe("done");
    expect(activityPct(withEvidence, "trust")).toBeGreaterThan(unverified);
    const dq = (x: ModelState) => areaScores(x).find((s) => s.area.id === "dq")!;
    expect(dq(withEvidence).artefactPct).toBeGreaterThan(dq(m).artefactPct);
    expect(missionCoverage(withEvidence).find((s) => s.mission.id === "trust")!.coverage).toBeGreaterThan(missionCoverage(m).find((s) => s.mission.id === "trust")!.coverage);
  });
  it("applies the same rule to the approved-outputs KPI", () => {
    const m = createSeed();
    const k = m.kpis.find((x) => x.metric === "artefacts_approved")!;
    const before = kpiCurrent(m, k);
    const broken = structuredClone(m);
    broken.delivery = {};
    expect(kpiCurrent(broken, k)).toBeLessThan(before);
  });
  it("reports how many items still lack evidence", () => {
    const m = own();
    m.activityStatus["dq-a1"] = "done";
    m.activityStatus["dq-a2"] = "done";
    m.artefacts["dq-rules"] = "Approved";
    expect(unverifiedCounts(m, ["dq-a1", "dq-a2", "dq-a3"], ["dq-rules", "dq-scorecard"])).toEqual({ activities: 2, artefacts: 1 });
  });
});

describe("demo evidence", () => {
  const m = createSeed();
  it("delivers every item the demo shows as Done or Approved", () => {
    for (const a of PRACTICE_ACTIVITIES.filter((x) => m.activityStatus[x.id] === "done")) expect(isDelivered(m, a.id), a.id).toBe(true);
    for (const a of ALL_ARTEFACTS.filter((x) => m.artefacts[x.id] === "Approved")) expect(isDelivered(m, a.id), a.id).toBe(true);
    expect(unverifiedCounts(m, PRACTICE_ACTIVITIES.map((a) => a.id), ALL_ARTEFACTS.map((a) => a.id))).toEqual({ activities: 0, artefacts: 0 });
  });
  it("shows items in progress as partly evidenced (never complete), and gives none to items not started", () => {
    const wip = PRACTICE_ACTIVITIES.filter((x) => m.activityStatus[x.id] === "in_progress");
    for (const a of wip) expect(deliveryState(m, a.id).verified, a.id).toBe(false);
    expect(wip.filter((a) => { const s = deliveryState(m, a.id); return s.evidenceDone + s.criteriaDone > 0; }).length).toBeGreaterThanOrEqual(12);
    for (const a of PRACTICE_ACTIVITIES.filter((x) => m.activityStatus[x.id] === "not_started")) expect(m.delivery?.[a.id], a.id).toBeUndefined();
  });
  it("only links records that exist and notes or addresses that validate", () => {
    for (const [id, d] of Object.entries(m.delivery ?? {})) {
      const g = guideFor(id)!;
      expect(g, id).toBeDefined();
      for (const [slot, link] of Object.entries(d.evidence)) {
        expect(Number(slot), id).toBeLessThan(g.deliverables.length);
        expect(validateEvidence(m, link), `${id}[${slot}]`).toBeNull();
      }
      for (const i of d.criteria) expect(i, id).toBeLessThan(g.done.length);
    }
  });
});

describe("saved models", () => {
  it("keeps a current, complete model as the same object", () => {
    const m = createSeed();
    expect(upgradeModel(m)).toBe(m);
  });
  it("starts a blank model with no evidence", () => {
    expect(createBlankModel().delivery).toEqual({});
  });
  it("gives an own model without evidence an empty record, keeps its statuses, and flags Done as evidence missing", () => {
    const old = own();
    delete (old as Partial<ModelState>).delivery;
    old.activityStatus = { "dq-a1": "done", "dq-a2": "in_progress" };
    old.artefacts = { "dq-rules": "Approved" };
    const up = upgradeModel(old);
    expect(up.delivery).toEqual({});
    expect(up.activityStatus["dq-a1"]).toBe("done");
    expect(up.artefacts["dq-rules"]).toBe("Approved");
    expect(effectiveActivity(up, "dq-a1")).toBe("done_unverified");
    expect(effectiveActivity(up, "dq-a2")).toBe("in_progress");
    expect(artefactApprovedWithoutEvidence(up, "dq-rules")).toBe(true);
  });
  it("gives an older demo save its demo evidence for items already under way, none for items not started", () => {
    const old = createSeed();
    delete (old as Partial<ModelState>).delivery;
    old.activityStatus["dq-a4"] = "not_started";
    const up = upgradeModel(old);
    expect(isDelivered(up, "dq-a1")).toBe(true);
    expect(up.delivery?.["dq-a2"]).toBeDefined();
    expect(up.delivery?.["dq-a4"]).toBeUndefined();
    expect(up.activityStatus["dq-a1"]).toBe("done");
  });
  it("keeps a status the person set on an item the demo has no evidence for, flagged as missing evidence", () => {
    const old = createSeed();
    old.activityStatus["bigdata-a1"] = "done";
    expect(effectiveActivity(old, "bigdata-a1")).toBe("done_unverified");
    expect(old.activityStatus["bigdata-a1"]).toBe("done");
  });
});

import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed, upgradeModel } from "@/domain/seed";
import {
  approveItem, deliverFully, effectiveActivity, effectiveArtefact, isAwaitingReview, itemOwnerRoleId, requestActivityStatus,
  requestArtefactStatus, reviewCounts, reviewerOptions, reviewQueue, sendBackItem, setEvidence,
} from "@/domain/engine/delivery";
import { activityPct } from "@/domain/engine/practice";
import { DEMO_AWAITING_REVIEW } from "@/domain/seed-delivery";
import { parseModelFile, modelFileText } from "@/domain/engine/model-file";
import { buildReport } from "@/domain/engine/report";
import { isPublicPath } from "@/lib/cloud/paths";
import { PAGE_GUIDE } from "@/domain/guide";
import type { ModelState } from "@/domain/types";

const ACT = "metadata-a1"; // a practice under way in the demo
const named = (m: ModelState) => { m.roles.push({ id: "r-rev", name: "Head of Data Governance", bodyId: m.bodies[0]?.id ?? "b", holder: "Ana Ruiz", capacity: 50 }); return m; };
const own = () => { const m = createBlankModel(); m.kind = "own"; return m; };

describe("evidence review", () => {
  it("puts a delivered Done item in the review queue and counts it as in progress until approved", () => {
    const m = createSeed();
    const before = activityPct(m, "metadata");
    deliverFully(m, ACT);
    expect(requestActivityStatus(m, ACT, "done").ok).toBe(true);
    expect(effectiveActivity(m, ACT)).toBe("awaiting_review");
    expect(reviewQueue(m).some((q) => q.id === ACT)).toBe(true);
    const waiting = activityPct(m, "metadata");
    const reviewer = reviewerOptions(m, ACT)[0]!;
    expect(approveItem(m, ACT, reviewer.id).ok).toBe(true);
    expect(effectiveActivity(m, ACT)).toBe("done");
    expect(activityPct(m, "metadata")).toBeGreaterThan(waiting);
    expect(waiting).toBeGreaterThanOrEqual(before);
    expect(m.delivery![ACT]!.review).toMatchObject({ state: "approved", reviewerRoleId: reviewer.id });
  });

  it("refuses the item's owner, unnamed roles and the same person as reviewer", () => {
    const m = createSeed();
    deliverFully(m, ACT);
    requestActivityStatus(m, ACT, "done");
    const ownerId = itemOwnerRoleId(ACT)!;
    expect(reviewerOptions(m, ACT).some((r) => r.id === ownerId)).toBe(false);
    expect(reviewerOptions(m, ACT).every((r) => Boolean(r.holder))).toBe(true);
    expect(approveItem(m, ACT, ownerId).ok).toBe(false);
    const vacant = m.roles.find((r) => !r.holder)!;
    expect(approveItem(m, ACT, vacant.id).ok).toBe(false);
    // Same person holding a second role is not a second pair of eyes.
    const owner = m.roles.find((r) => r.id === ownerId)!;
    m.roles.push({ id: "r-twin", name: "Acting steward", bodyId: owner.bodyId, holder: owner.holder, capacity: 10 });
    expect(approveItem(m, ACT, "r-twin").ok).toBe(false);
    expect(effectiveActivity(m, ACT)).toBe("awaiting_review");
  });

  it("sends back with a note, drops the status and asks again after resubmission", () => {
    const m = createSeed();
    deliverFully(m, ACT);
    requestActivityStatus(m, ACT, "done");
    const reviewer = reviewerOptions(m, ACT)[0]!;
    expect(sendBackItem(m, ACT, reviewer.id, "no").ok).toBe(false);
    expect(sendBackItem(m, ACT, reviewer.id, "The quality strategy is still a draft.").ok).toBe(true);
    expect(m.activityStatus[ACT]).toBe("in_progress");
    expect(m.delivery![ACT]!.review).toMatchObject({ state: "sent_back", note: "The quality strategy is still a draft." });
    expect(reviewCounts(m).sentBack).toBeGreaterThanOrEqual(1);
    requestActivityStatus(m, ACT, "done");
    expect(m.delivery![ACT]!.review!.state).toBe("awaiting");
  });

  it("goes back to the reviewer when evidence changes after approval", () => {
    const m = createSeed();
    deliverFully(m, ACT);
    requestActivityStatus(m, ACT, "done");
    approveItem(m, ACT, reviewerOptions(m, ACT)[0]!.id);
    setEvidence(m, ACT, 0, { kind: "note", ref: "Replaced by the approved quality strategy, version two." });
    expect(effectiveActivity(m, ACT)).toBe("awaiting_review");
  });

  it("treats outputs the same way", () => {
    const m = named(own());
    deliverFully(m, "dq-rules");
    expect(requestArtefactStatus(m, "dq-rules", "Approved").ok).toBe(true);
    expect(effectiveArtefact(m, "dq-rules")).toBe("Draft");
    expect(isAwaitingReview(m, "dq-rules")).toBe(true);
    expect(approveItem(m, "dq-rules", "r-rev").ok).toBe(true);
    expect(effectiveArtefact(m, "dq-rules")).toBe("Approved");
  });

  it("shows the demo with a short review queue", () => {
    const m = createSeed();
    const c = reviewCounts(m);
    expect(c.awaiting).toBe(DEMO_AWAITING_REVIEW.size);
    expect(reviewQueue(m).map((q) => q.id).sort()).toEqual([...DEMO_AWAITING_REVIEW].sort());
  });
});

describe("review migration of saved models", () => {
  const stripReviews = (m: ModelState) => { for (const d of Object.values(m.delivery ?? {})) delete d.review; return m; };

  it("keeps the demo's own approvals and queues the rest", () => {
    const legacy = stripReviews(createSeed());
    const up = upgradeModel(legacy);
    expect(up.delivery!["governance-a1"]!.review!.state).toBe("approved");
    for (const id of DEMO_AWAITING_REVIEW) expect(up.delivery![id]!.review!.state).toBe("awaiting");
    expect(reviewCounts(up).awaiting).toBe(DEMO_AWAITING_REVIEW.size);
  });

  it("puts an own model's evidenced Done items in review and leaves Done without evidence flagged", () => {
    const m = own();
    m.activityStatus["dq-a1"] = "done";
    deliverFully(m, "dq-a1");
    m.activityStatus["dq-a3"] = "done";
    stripReviews(m);
    const up = upgradeModel(m);
    expect(effectiveActivity(up, "dq-a1")).toBe("awaiting_review");
    expect(up.delivery!["dq-a1"]!.review!.state).toBe("awaiting");
    expect(effectiveActivity(up, "dq-a3")).toBe("done_unverified");
  });

  it("drops malformed review records", () => {
    const m = createSeed();
    (m.delivery!["governance-a1"] as unknown as { review: unknown }).review = { state: "yes please" };
    const up = upgradeModel(m);
    // The broken record is removed, then the legacy rule restores the demo approval.
    expect(up.delivery!["governance-a1"]!.review!.state).toBe("approved");
  });
});

describe("model as a file", () => {
  it("round-trips an own model", () => {
    const m = own();
    m.orgName = "Northwind Foods";
    const res = parseModelFile(modelFileText(m));
    expect(res.ok).toBe(true);
    if (res.ok) { expect(res.model.kind).toBe("own"); expect(res.model.orgName).toBe("Northwind Foods"); expect(res.summary).toContain("Northwind Foods"); }
  });

  it("rejects files that are not models, with a plain reason", () => {
    expect(parseModelFile("not json")).toMatchObject({ ok: false });
    expect(parseModelFile(JSON.stringify({ hello: 1 }))).toMatchObject({ ok: false });
    const newer = { ...own(), schemaVersion: "govos/9.0" };
    const res = parseModelFile(JSON.stringify(newer));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/newer version/);
    expect(parseModelFile("x".repeat(5 * 1024 * 1024 + 1))).toMatchObject({ ok: false });
  });

  it("never fills an older own file with demo records", () => {
    const m = own();
    m.orgName = "Northwind Foods";
    const legacy = { ...m, schemaVersion: "govos/2.2" } as Partial<ModelState>;
    delete legacy.kind;
    const res = parseModelFile(JSON.stringify(legacy));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.model.kind).toBe("own");
      expect(res.model.roles.some((r) => r.holder === "Elena Marsh")).toBe(false);
      expect(res.model.orgName).toBe("Northwind Foods");
    }
  });

  it("opens a blueprint download that wraps the model", () => {
    const res = parseModelFile(JSON.stringify({ model: createSeed() }));
    expect(res.ok).toBe(true);
  });
});

describe("steering committee report", () => {
  it("summarises the demo with every section filled", () => {
    const r = buildReport(createSeed());
    expect(r.company).toBe("Halvard Group");
    expect(r.missions).toHaveLength(6);
    expect(r.gaps.length).toBeGreaterThan(0);
    expect(r.issues.length).toBeGreaterThan(0);
    expect(r.aiRules.length).toBeGreaterThan(0);
    expect(r.aiRules.every((a) => typeof a.logged === "boolean" && a.risk.length > 0)).toBe(true);
    expect(r.decisions.some((d) => d.what.startsWith("Approve or send back"))).toBe(true);
    expect(r.next90.length).toBeGreaterThan(0);
    expect(r.summary.awaitingReview).toBe(DEMO_AWAITING_REVIEW.size);
  });

  it("works on an empty own model without demo content", () => {
    const m = own();
    m.orgName = "Northwind Foods";
    const r = buildReport(m);
    expect(r.company).toBe("Northwind Foods");
    expect(r.kind).toBe("own");
    expect(JSON.stringify(r)).not.toContain("Halvard");
  });
});

describe("about page and report wiring", () => {
  it("makes About public and gives Report a page guide", () => {
    expect(isPublicPath("/about")).toBe(true);
    expect(isPublicPath("/report")).toBe(false);
    expect(PAGE_GUIDE["/report"]!.purpose.length).toBeLessThan(320);
  });
});

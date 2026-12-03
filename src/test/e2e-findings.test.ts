import { describe, expect, it } from "vitest";
import { createBlankModel } from "../domain/engine/from-answers";
import { createSeed } from "../domain/seed";
import { isFreshOwnModel } from "../domain/engine/fresh";
import { buildReport } from "../domain/engine/report";
import { assignPerson } from "../domain/starter-roles";
import { PAGE_GUIDE } from "../domain/guide";

describe("findings from the end-to-end journey", () => {
  it("an own model is fresh until a person, data or a system is added", () => {
    const m = createBlankModel();
    expect(isFreshOwnModel(m)).toBe(true);
    assignPerson(m, "r-cdo", "Ingrid Solberg");
    expect(isFreshOwnModel(m)).toBe(false);
    const n = createBlankModel();
    n.terms.push({ id: "t", name: "Net revenue", definition: "x", domain: "Finance", status: "Draft", ownerRoleId: null, stewardRoleId: null, cdeIds: [], synonyms: [], classification: "Internal", updated: "2026-12-01", reviewDue: "2027-12-01", history: [] });
    expect(isFreshOwnModel(n)).toBe(false);
    expect(isFreshOwnModel(createSeed())).toBe(false);
  });

  it("Start here has a text for an own model that is no longer empty", () => {
    const g = PAGE_GUIDE["/overview"]!;
    expect(g.ownStartedPurpose).toBeTruthy();
    expect(g.ownStartedPurpose).not.toMatch(/starts empty/i);
  });

  it("the report does not claim reviews when nothing has been delivered", () => {
    const m = createBlankModel();
    expect(buildReport(m).summary.reviewedItems).toBe(0);
    m.delivery = { "gov-a1": { criteria: [0], evidence: {}, review: { state: "approved", reviewerRoleId: "r-cdo", at: "2026-12-01" } } };
    expect(buildReport(m).summary.reviewedItems).toBe(1);
  });
});

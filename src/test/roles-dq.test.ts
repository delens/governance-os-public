import { describe, expect, it } from "vitest";
import { removeRoleFrom, roleReferences } from "@/domain/engine/roles";
import { closeBlocker, isPlaceholder } from "@/domain/engine/dq";
import { createSeed } from "@/domain/seed";
import { useGov } from "@/store/model";

describe("role delete", () => {
  it("lists systems, AI datasets, ethics reviews, communications and terms that name the role", () => {
    const m = createSeed();
    const id = m.roles[0]!.id;
    m.systems[0]!.custodianRoleId = id;
    m.aiDatasets[0]!.ownerRoleId = id;
    m.ethicsReviews[0]!.ownerRoleId = id;
    m.commsPlan[0]!.ownerRoleId = id;
    m.terms[0]!.stewardRoleId = id;
    const kinds = new Set(roleReferences(m, id).map((r) => r.kind));
    for (const k of ["System", "AI dataset", "Ethics review", "Communication", "Glossary term"]) expect(kinds.has(k)).toBe(true);
  });

  it("clears every optional pointer when a role is removed", () => {
    const m = createSeed();
    const id = "r-temp";
    m.roles.push({ id, name: "Temp", bodyId: m.bodies[0]!.id, holder: null, capacity: 0 });
    m.roles[0]!.backupRoleId = id;
    m.cdes[0]!.ownerRoleId = id;
    m.terms[0]!.ownerRoleId = id;
    m.systems[0]!.custodianRoleId = id;
    const p = Object.keys(m.raci)[0]!;
    m.raci[p]![id] = "R";
    removeRoleFrom(m, id);
    expect(JSON.stringify(m)).not.toContain(`"${id}"`);
  });
});

describe("closing a quality issue", () => {
  it("treats stand-in text as missing", () => {
    expect(isPlaceholder("To be analysed")).toBe(true);
    expect(isPlaceholder("TBD")).toBe(true);
    expect(isPlaceholder("Duplicate supplier records created by the onboarding form")).toBe(false);
  });

  it("refuses to close until root cause and remediation are written, and can reopen", () => {
    const m = createSeed();
    const i = m.dqIssues.find((x) => x.stage !== "Closed")!;
    i.stage = "Validation";
    i.rootCause = "To be analysed";
    i.remediation = "To be defined";
    useGov.setState({ model: m });
    expect(closeBlocker(i)).toMatch(/root cause and remediation/);
    expect(useGov.getState().advanceIssue(i.id)).toBe(false);
    useGov.getState().edit((x) => { const t = x.dqIssues.find((y) => y.id === i.id)!; t.rootCause = "Free-text country field in the onboarding form"; t.remediation = "Replace with a validated country list and backfill"; });
    expect(useGov.getState().advanceIssue(i.id)).toBe(true);
    expect(useGov.getState().model.dqIssues.find((y) => y.id === i.id)!.stage).toBe("Closed");
    useGov.getState().moveIssueBack(i.id);
    expect(useGov.getState().model.dqIssues.find((y) => y.id === i.id)!.stage).toBe("Validation");
  });
});

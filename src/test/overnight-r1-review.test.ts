import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { deleteDqRule, newRuleId } from "../domain/engine/dq";
import { simulate, defaultChoices } from "../domain/engine/simulation";
import { SCENARIOS } from "../domain/scenarios";
import { FEATURE_COPY } from "../lib/cloud/plans";
import { QUESTIONS } from "../domain/seed";

describe("external review quick wins", () => {
  it("deleting a rule drops it from issues and unlinks the technical rules that implemented it", () => {
    const m = createSeed();
    m.dqIssues[0]!.ruleIds = ["party_on_master", "data_on_time"];
    deleteDqRule(m, "party_on_master");
    expect(m.dqRules.some((r) => r.id === "party_on_master")).toBe(false);
    expect(m.dqIssues[0]!.ruleIds).toEqual(["data_on_time"]);
    for (const id of ["t_erp_customer_on_mdm", "t_crm_account_on_mdm"]) expect(m.dqRules.find((r) => r.id === id)!.implementsRuleId).toBeUndefined();
  });
  it("new rule ids do not collide within the same millisecond", () => {
    const ids = new Set(Array.from({ length: 200 }, () => newRuleId("rule")));
    expect(ids.size).toBe(200);
  });
  it("the quick diagnostic copy matches the number of quick questions", () => {
    const n = QUESTIONS.filter((q) => q.inQuick).length;
    expect(n).toBe(3);
    expect(FEATURE_COPY["quick-diagnostic"].body).toMatch(/^Three workplace situations/);
  });
  it("an escalation adds oversight but does not shorten the step", () => {
    const m = createSeed();
    const sc = SCENARIOS.find((s) => m.workflows.some((w) => w.processId === s.processId && w.steps.length))!;
    const wf = m.workflows.find((w) => w.processId === sc.processId)!;
    const step = wf.steps[0]!;
    Object.assign(step, { slaHours: 130, escalateAfterHours: 48, escalationRoleId: "r-hodg", roleId: "r-hodg" });
    const res = simulate(m, { ...sc, vacateRoleIds: [] }, defaultChoices(sc));
    expect(res.events.some((e) => e.kind === "escalation" && e.action.includes(step.name))).toBe(true);
    const done = res.events.find((e) => e.action.startsWith(`Completed "${step.name}"`))!;
    expect(Number(/\((\d+)h\)/.exec(done.action)![1])).toBeGreaterThanOrEqual(130);
  });
});

import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed, upgradeModel } from "@/domain/seed";
import { defaultRoleIds, isVacant, needsPerson, roleLabel } from "@/domain/engine/helpers";
import { workflowWarnings } from "@/domain/engine/workflow";
import {
  addRoleTo,
  applyStarterRoles,
  assignPerson,
  declineStarterRoles,
  markRoleVacant,
  missingStarterRoles,
  needsStarterRoleOffer,
  STARTER_ROLES,
} from "@/domain/starter-roles";
import type { ModelState, Workflow } from "@/domain/types";

const clone = <T>(x: T): T => structuredClone(x);

const HALVARD_PEOPLE = ["Elena Marsh", "David Okafor", "Priya Raman", "Marco Bellini", "Hannah Lee", "Tom Hale", "Aisha Khan", "Lena Vogel", "Raj Patel", "Sofia Mendes"];

describe("starter roles for own models", () => {
  it("starts an own model with a realistic mid-size role pack, all as editable templates", () => {
    const m = createBlankModel();
    expect(m.kind).toBe("own");
    expect(m.roles.length).toBe(STARTER_ROLES.length);
    expect(m.roles.length).toBeGreaterThanOrEqual(12);
    expect(m.roles.every((r) => r.holder == null && r.template === true)).toBe(true);
    expect(m.roles.every((r) => !HALVARD_PEOPLE.includes(r.holder ?? ""))).toBe(true);
    const names = m.roles.map((r) => r.name).join(" ");
    expect(names).toMatch(/Chief Data Officer/);
    expect(names).toMatch(/Data Governance Lead/);
    expect(names).toMatch(/Data Owner — Sales/);
    expect(names).toMatch(/Data Owner — Finance/);
    expect(names).toMatch(/Data Owner — Operations/);
    expect(names).toMatch(/Data Owner — HR/);
    expect(names).toMatch(/Data Steward/);
    expect(names).toMatch(/Custodian/);
    expect(names).toMatch(/Data Protection Officer/);
    expect(names).toMatch(/Information Security/);
    expect(names).toMatch(/AI \/ Analytics Lead/);
    expect(names).toMatch(/Process Owner/);
    expect(m.bodies.some((b) => b.name === "Data Governance Office")).toBe(true);
    expect(m.bodies.every((b) => !/Enterprise Data Office/i.test(b.name))).toBe(true);
    expect(defaultRoleIds(m)).toEqual({ owner: "r-hodg", escalation: "r-cdo" });
    expect(m.roles.every((r) => !isVacant(r))).toBe(true);
    expect(m.roles.every((r) => needsPerson(r))).toBe(true);
  });

  it("does not treat a template without a person as a vacant-owner dead end", () => {
    const m = createBlankModel();
    const wf: Workflow = {
      id: "wf-x", processId: "p-dq", name: "DQ issue resolution",
      steps: [
        { id: "s1", name: "Triage", roleId: "r-hodg", slaHours: 24, escalationRoleId: "r-cdo", escalateAfterHours: 36 },
        { id: "s2", name: "Approve", roleId: "r-cdo", slaHours: 24 },
      ],
    };
    const warnings = workflowWarnings(m, wf);
    expect(warnings.some((w) => w.kind === "dead_end" || w.kind === "vacant_owner")).toBe(false);
    expect(warnings.some((w) => w.kind === "name_person" && w.severity === "low")).toBe(true);
  });
});

describe("starter role migration", () => {
  it("offers the pack on a thin own model and adds only missing roles, never demo people", () => {
    const m = createBlankModel();
    m.roles = [
      { id: "r-cdo", name: "Chief Data Officer", bodyId: "b-council", holder: null, capacity: 0 },
      { id: "r-hodg", name: "Head of Data Governance", bodyId: "b-cdo", holder: null, capacity: 0, backupRoleId: "r-cdo" },
    ];
    expect(needsStarterRoleOffer(m)).toBe(true);
    const before = missingStarterRoles(m).length;
    expect(before).toBeGreaterThan(8);
    applyStarterRoles(m);
    expect(m.roles.some((r) => r.id === "r-cdo" && r.name === "Chief Data Officer")).toBe(true);
    expect(m.roles.some((r) => r.id === "r-hodg" && r.name === "Head of Data Governance")).toBe(true);
    expect(m.roles.find((r) => r.id === "r-cdo")?.template).toBe(true);
    expect(m.roles.length).toBe(STARTER_ROLES.length);
    expect(m.roles.every((r) => r.holder == null)).toBe(true);
    expect(m.roles.some((r) => HALVARD_PEOPLE.includes(r.holder ?? ""))).toBe(false);
    expect(needsStarterRoleOffer(m)).toBe(false);
  });

  it("keeps an existing named person and can be declined", () => {
    const m = createBlankModel();
    m.roles = [{ id: "r-cdo", name: "Chief Data Officer", bodyId: "b-council", holder: "Ada Lovelace", capacity: 40 }];
    applyStarterRoles(m);
    expect(m.roles.find((r) => r.id === "r-cdo")?.holder).toBe("Ada Lovelace");
    const n = createBlankModel();
    n.roles = n.roles.slice(0, 2);
    declineStarterRoles(n);
    expect(needsStarterRoleOffer(n)).toBe(false);
  });

  it("does not inject starter or demo roles when upgrading an own model that has none", () => {
    const blank = createBlankModel();
    const old = { ...clone(blank), kind: "own" as const, schemaVersion: "govos/2.0", orgName: "Acme", roles: [], controls: [] } as unknown as ModelState;
    const up = upgradeModel(old);
    const seed = createSeed();
    expect(up.roles).toEqual([]);
    expect(up.roles.some((r) => seed.roles.some((s) => s.id === r.id && s.holder === r.holder && r.holder != null))).toBe(false);
    expect(needsStarterRoleOffer(up)).toBe(true);
  });
});

describe("adding and naming roles", () => {
  it("adds a role from the picker and can assign a person or mark the post vacant", () => {
    const m = createBlankModel();
    const role = addRoleTo(m, { name: "Data Owner — Marketing", bodyId: "b-owners", backupRoleId: "r-hodg" });
    expect(role).toBeTruthy();
    expect(role!.template).toBe(true);
    expect(role!.holder).toBeNull();
    expect(role && !isVacant(role)).toBe(true);
    expect(assignPerson(m, role!.id, "Jamie Cole")).toBe(true);
    expect(m.roles.find((r) => r.id === role!.id)?.holder).toBe("Jamie Cole");
    expect(m.roles.find((r) => r.id === role!.id)?.template).toBeUndefined();
    expect(roleLabel(m, role!.id)).toBe("Data Owner — Marketing — Jamie Cole");
    expect(markRoleVacant(m, role!.id)).toBe(true);
    const vacant = m.roles.find((r) => r.id === role!.id)!;
    expect(isVacant(vacant)).toBe(true);
    expect(vacant.template).toBeUndefined();
    expect(addRoleTo(m, { name: "   " })).toBeNull();
  });
});

describe("Halvard demo owners", () => {
  it("has filled owners except the known supply-chain vacancy", () => {
    const m = createSeed();
    const vacant = m.roles.filter((r) => isVacant(r));
    expect(vacant.map((r) => r.id)).toEqual(["r-sc-owner"]);
    expect(m.roles.filter((r) => r.holder).length).toBeGreaterThanOrEqual(14);
  });
});

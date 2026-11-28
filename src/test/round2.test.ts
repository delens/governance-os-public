import { describe, expect, it } from "vitest";
import { createSeed, upgradeModel, createBlankModel } from "@/domain/seed";
import { bodyAndDescendants, bodyReferences, processReferences, removeProcessFrom, newProcess, removeBodyFrom } from "@/domain/engine/structure";
import { systemReferences, hopProblem, addHop, removeHop, newSystem, removeSystemFrom } from "@/domain/engine/estate";
import { comparisonBaseline } from "@/domain/engine/simulation";
import { defaultRoleIds } from "@/domain/engine/helpers";
import { controlsForMission, kpisForMission, missionForKpi } from "@/domain/engine/links";
import type { ModelState, SimulationRun } from "@/domain/types";

const clone = <T>(x: T): T => structuredClone(x);

describe("round 2: own model upgrade", () => {
  it("never pulls demo records into an own model with an old schema", () => {
    const blank = createBlankModel();
    const old = { ...clone(blank), kind: "own", schemaVersion: "govos/2.0", orgName: "Acme", roles: [], controls: [] } as unknown as ModelState;
    const up = upgradeModel(old);
    const seed = createSeed();
    expect(up.kind).toBe("own");
    expect(up.orgName).toBe("Acme");
    expect(up.roles.some((r) => seed.roles.some((s) => s.id === r.id))).toBe(false);
    expect(up.controls).toHaveLength(0);
    expect(up.cdes.every((c) => !seed.cdes.some((s) => s.id === c.id))).toBe(true);
  });
});

describe("round 2: bodies and processes", () => {
  it("blocks deleting a body that roles or child bodies use", () => {
    const m = createSeed();
    const used = m.bodies.find((b) => bodyReferences(m, b.id).length > 0);
    expect(used).toBeDefined();
    const x = clone(m);
    x.bodies.push({ ...x.bodies[0]!, id: "b-test", name: "Test", parentId: x.bodies[0]!.id });
    expect(bodyReferences(x, "b-test")).toHaveLength(0);
    expect(bodyAndDescendants(x, x.bodies[0]!.id).has("b-test")).toBe(true);
    removeBodyFrom(x, "b-test");
    expect(x.bodies.some((b) => b.id === "b-test")).toBe(false);
  });
  it("guards processes used by controls or scenarios and drops the RACI row on delete", () => {
    const m = createSeed();
    expect(processReferences(m, m.controls[0]!.linkedProcessId).length).toBeGreaterThan(0);
    const x = clone(m);
    const p = newProcess();
    x.processes.push(p);
    x.raci[p.id] = {};
    expect(processReferences(x, p.id)).toHaveLength(0);
    removeProcessFrom(x, p.id);
    expect(x.processes.some((q) => q.id === p.id)).toBe(false);
    expect(p.id in x.raci).toBe(false);
  });
});

describe("round 2: systems and hops", () => {
  it("blocks deleting a system with hops, adds and removes hops", () => {
    const m = createSeed();
    expect(m.systems.some((s) => systemReferences(m, s.id).length > 0)).toBe(true);
    const x = clone(m);
    const a = { ...newSystem(), id: "sys-a" };
    const b = { ...newSystem(), id: "sys-b" };
    x.systems.push(a, b);
    expect(hopProblem(x, a.id, a.id)).toBeTruthy();
    expect(hopProblem(x, a.id, "nope")).toBeTruthy();
    expect(hopProblem(x, a.id, b.id)).toBeNull();
    const [c1, c2] = [x.cdes[0]!.id, x.cdes[1]!.id];
    addHop(x, c1, a.id, b.id, "Automated");
    addHop(x, c2, a.id, b.id, "Automated");
    const hops = x.flows.filter((f) => f.from === a.id && f.to === b.id);
    expect(hops).toHaveLength(1);
    expect(hops[0]!.cdeIds).toEqual([c1, c2]);
    expect(systemReferences(x, a.id)).toHaveLength(1);
    removeHop(x, hops[0]!.id, c1);
    expect(x.flows.some((f) => f.id === hops[0]!.id)).toBe(true);
    removeHop(x, hops[0]!.id, c2);
    expect(systemReferences(x, a.id)).toHaveLength(0);
    removeSystemFrom(x, a.id);
    expect(x.systems.some((s) => s.id === a.id)).toBe(false);
  });
});

describe("round 2: simulation baseline", () => {
  it("compares only with an earlier run of the same scenario and choices", () => {
    const base = { scenarioId: "s1", date: "", modelVersion: 1 } as unknown as SimulationRun;
    const runs = [
      { ...base, id: "r1", choices: { a: "x" }, date: "2026-01-01" },
      { ...base, id: "r2", choices: { a: "y" }, date: "2026-01-02" },
      { ...base, id: "r3", scenarioId: "s2", choices: { a: "x" }, date: "2026-01-03" },
      { ...base, id: "r4", choices: { a: "x" }, date: "2026-01-04" },
      { ...base, id: "r5", choices: { a: "x" }, date: "2026-01-05" },
    ] as SimulationRun[];
    expect(comparisonBaseline(runs, "r4")?.id).toBe("r1");
    expect(comparisonBaseline(runs, "r2")).toBeUndefined();
    expect(comparisonBaseline(runs, undefined)).toBeUndefined();
  });
});

describe("round 2: default roles", () => {
  it("falls back to existing roles and handles none", () => {
    const m = createSeed();
    expect(defaultRoleIds(m).owner).toBe("r-hodg");
    const x = clone(m); x.roles = x.roles.filter((r) => r.id !== "r-hodg");
    const d = defaultRoleIds(x);
    expect(x.roles.some((r) => r.id === d.owner)).toBe(true);
    x.roles = [];
    expect(defaultRoleIds(x)).toEqual({ owner: "", escalation: "" });
  });
});

describe("round 2: missions links", () => {
  it("links live KPIs and controls to missions", () => {
    const m = createSeed();
    const live = m.kpis.find((k) => k.metric)!;
    expect(missionForKpi(live)).toBeDefined();
    const total = ["decide", "trust", "know", "protect", "estate", "stick"].reduce((n, id) => n + controlsForMission(m, id).length + kpisForMission(m, id).length, 0);
    expect(total).toBeGreaterThan(0);
  });
});

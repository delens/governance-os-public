import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { exportContractsCsv, exportProcessingCsv } from "@/domain/engine/sheet-export";
import { applyRegister, applyRegisterUpdates, previewRegister } from "@/domain/engine/register-import";
import { EXISTING_REASON } from "@/domain/engine/update-plan";

describe("review C B1: processing records survive export and re-import", () => {
  it("a processor stays a processor, with the controllers it serves", () => {
    const src = createSeed();
    const p = src.processingActivities![0]!;
    Object.assign(p, { role: "processor", controllersServed: "Customer AB, privacy@customer.example", processingForControllers: "Hosting of their order data" });
    src.processingActivities![1]!.role = "joint-controller";
    const csv = exportProcessingCsv(src);
    expect(csv.split("\n")[0]).toMatch(/Role,Controllers served,Processing for controllers/);
    const dst = createBlankModel();
    dst.systems = structuredClone(src.systems); dst.roles = structuredClone(src.roles);
    const prev = previewRegister(dst, "processing", csv);
    expect(prev.skipped).toEqual([]);
    applyRegister(dst, prev);
    const pick = (a: NonNullable<typeof src.processingActivities>[number]) => ({ name: a.name, role: a.role ?? "controller", served: a.controllersServed ?? "", forc: a.processingForControllers ?? "", purpose: a.purpose, basis: a.lawfulBasis, recipients: a.recipients, dpia: a.dpia, systems: a.systemIds });
    expect(dst.processingActivities!.map(pick)).toEqual(src.processingActivities!.map(pick));
  });
});

describe("review C B2: data contracts can be updated from a sheet", () => {
  it("re-importing the exported contracts changes nothing and skips nothing", () => {
    const m = createSeed();
    const p = previewRegister(m, "contracts", exportContractsCsv(m), { update: true });
    expect(p.skipped.filter((s) => s.reason !== EXISTING_REASON)).toEqual([]);
    expect(p.updates).toEqual([]);
    expect(p.unchanged).toBeGreaterThan(0);
  });
  it("an edited cell becomes an update, applied only when updating is on", () => {
    const m = createSeed();
    const csv = exportContractsCsv(m);
    const flowWith = m.flows.find((f) => f.contract && f.contract.status !== "none")!;
    const old = flowWith.contract!.schema;
    expect(csv).toContain(`"${old}"`);
    const edited = csv.replace(`"${old}"`, "Order id; amount; currency; booked on");
    const off = previewRegister(m, "contracts", edited);
    expect(off.updates).toHaveLength(1);
    expect(off.skipped.some((s) => s.reason === EXISTING_REASON)).toBe(true);
    const on = previewRegister(m, "contracts", edited, { update: true });
    expect(on.updates[0]!.changes.map((c) => c.column)).toEqual(["Schema"]);
    applyRegisterUpdates(m, on);
    const changed = m.flows.find((f) => f.id === on.updates[0]!.id)!;
    expect(changed.contract!.schema).toBe("Order id; amount; currency; booked on");
    expect(flowWith).toBeTruthy();
  });
  it("the import card offers Update existing for contracts too", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("src/components/gov/RegisterImportCard.tsx", "utf8")).not.toMatch(/kind !== "contracts"/);
  });
});

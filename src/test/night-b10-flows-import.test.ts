import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { exportFlowsCsv, exportSystemsCsv, REGISTER_CSV } from "@/domain/engine/sheet-export";
import { applyRegister, applyRegisterUpdates, previewRegister, REGISTER_KINDS, registerTemplate } from "@/domain/engine/register-import";

describe("night round B10: lineage hops from a spreadsheet", () => {
  it("is offered on the import page and has a download", () => {
    expect(REGISTER_KINDS.some((k) => k.id === "flows")).toBe(true);
    expect(REGISTER_CSV.flows.build).toBe(exportFlowsCsv);
  });
  it("systems first, then hops: the Halvard lineage rebuilds in an empty model", () => {
    const h = createSeed();
    const m = createBlankModel();
    const noSystems = previewRegister(m, "flows", exportFlowsCsv(h));
    expect(noSystems.items).toEqual([]);
    expect(noSystems.skipped[0]!.reason).toMatch(/Import or add the system first/);
    applyRegister(m, previewRegister(m, "systems", exportSystemsCsv(h)), { createRoles: true });
    // data elements are not in the blank model, so they are noted, not invented
    const p = previewRegister(m, "flows", exportFlowsCsv(h));
    expect(p.skipped).toEqual([]);
    expect(p.items.length).toBe(h.flows.length);
    applyRegister(m, p, {});
    const name = (mm: typeof m, id: string) => mm.systems.find((s) => s.id === id)!.name;
    const sig = (mm: typeof m) => mm.flows.map((f) => `${name(mm, f.from)}>${name(mm, f.to)}|${f.mode}|${f.controlled}`).sort();
    expect(sig(m)).toEqual(sig(h));
  });
  it("re-importing the export changes nothing; a changed control updates in place only when asked", () => {
    const m = createSeed();
    const csv = exportFlowsCsv(m);
    const same = previewRegister(m, "flows", csv, { update: true });
    expect(same.items).toEqual([]);
    expect(same.updates).toEqual([]);
    expect(same.unchanged).toBe(m.flows.length);
    const f = m.flows[0]!;
    const lines = csv.split(/\r?\n/);
    const header = lines[0]!.split(",");
    const ctl = header.indexOf("Controlled");
    const cells = lines[1]!.split(",");
    cells[ctl] = f.controlled ? "no" : "yes";
    const edited = [lines[0], cells.join(","), ...lines.slice(2)].join("\n");
    const off = previewRegister(m, "flows", edited);
    expect(off.updates.length).toBe(1);
    expect(off.skipped.length).toBe(1);
    const on = previewRegister(m, "flows", edited, { update: true });
    expect(on.updates[0]!.changes).toEqual([{ column: "Controlled", from: f.controlled ? "yes" : "no", to: f.controlled ? "no" : "yes" }]);
    const was = f.controlled;
    applyRegisterUpdates(m, on);
    expect(m.flows[0]!.controlled).toBe(!was);
  });
  it("the template names two real systems and adds one hop; bad cells become notes", () => {
    const m = createSeed();
    const t = registerTemplate(m, "flows");
    const p = previewRegister(m, "flows", t);
    expect(p.items.length + p.unchanged + p.skipped.length).toBe(1);
    const bad = previewRegister(m, "flows", `From,To,Mode,Controlled,Data elements\n${m.systems[0]!.name},${m.systems[1]!.name},Sometimes,maybe,No such element`);
    expect(bad.warnings.map((w) => w.message).join(" ")).toMatch(/Mode "Sometimes".*Controlled "maybe".*"No such element"/);
    const self = previewRegister(m, "flows", `From,To\n${m.systems[0]!.name},${m.systems[0]!.name}`);
    expect(self.skipped[0]!.reason).toMatch(/same system/);
  });
});

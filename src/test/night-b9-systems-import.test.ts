import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "@/domain/seed";
import { exportSystemsCsv, REGISTER_CSV } from "@/domain/engine/sheet-export";
import { applyRegister, applyRegisterUpdates, previewRegister, REGISTER_KINDS, registerTemplate } from "@/domain/engine/register-import";

describe("night round B9: systems from a spreadsheet", () => {
  it("is offered on the import page and has a download", () => {
    expect(REGISTER_KINDS.some((k) => k.id === "systems")).toBe(true);
    expect(REGISTER_CSV.systems.build).toBe(exportSystemsCsv);
  });
  it("the Halvard systems export adds every system to an empty model with the same fields", () => {
    const halvard = createSeed();
    const blank = createBlankModel();
    const p = previewRegister(blank, "systems", exportSystemsCsv(halvard));
    expect(p.skipped).toEqual([]);
    expect(p.items.length).toBe(halvard.systems.length);
    applyRegister(blank, p, { createRoles: true });
    for (const s of halvard.systems) {
      const t = blank.systems.find((x) => x.name === s.name)!;
      expect({ layer: t.layer, kind: t.kind, tech: t.tech, classification: t.classification, rec: t.recoveryTested, pd: !!t.personalData })
        .toEqual({ layer: s.layer, kind: s.kind, tech: s.tech, classification: s.classification, rec: s.recoveryTested, pd: !!s.personalData });
    }
  });
  it("re-importing the same file changes nothing; an edited cell updates in place", () => {
    const m = createSeed();
    const csv = exportSystemsCsv(m);
    expect(previewRegister(m, "systems", csv, { update: true }).updates).toEqual([]);
    const first = m.systems[0]!;
    const target = first.layer === "Source" ? "Storage" : "Source";
    const edited = csv.replace(`${first.name},${first.layer}`, `${first.name},${target}`);
    const p = previewRegister(m, "systems", edited, { update: true });
    expect(p.updates.length).toBe(1);
    applyRegisterUpdates(m, p);
    expect(m.systems[0]!.layer).toBe(target);
  });
  it("the template imports cleanly into the demo", () => {
    const m = createSeed();
    const p = previewRegister(m, "systems", registerTemplate(m, "systems"));
    expect(p.items.length).toBe(1);
    expect(p.warnings.filter((w) => !w.message.includes("role"))).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createSeed } from "@/domain/seed";
import { applySheet, previewSheet } from "@/domain/engine/sheet-import";
import { findWeaknesses, SEV_ORDER } from "@/domain/engine/validation";
import { applyFixes, groupFindings, groupFixes } from "@/domain/engine/review-groups";
import type { Weakness } from "@/domain/types";

const w = (id: string, autoFix?: Weakness["autoFix"]): Weakness => ({ id, category: "CDE ownership", severity: "high", title: `CDE "${id}" has no accountable owner`, evidence: "", impact: "", fix: "", link: { to: "/design" }, ...(autoFix ? { autoFix } : {}) });

describe("round 12b: 'Apply fix to all N' for groups with the same auto-fix", () => {
  it("offered only when every finding has an auto-fix of the same kind", () => {
    const a = { kind: "assignCdeOwner", cdeId: "a", roleId: "r" } as const;
    const b = { kind: "assignCdeOwner", cdeId: "b", roleId: "r" } as const;
    expect(groupFixes([w("a", a), w("b", b)])).toHaveLength(2);
    expect(groupFixes([w("a", a), w("b")])).toBeNull();
    expect(groupFixes([w("a", a), w("b", { kind: "assignBackup", roleId: "x", backupRoleId: "y" })])).toBeNull();
  });
  it("at scale: one click fixes the whole group as one new version", () => {
    const m = createSeed(); const now = Date.now();
    applySheet(m, previewSheet(m, "cdes", `Name,Domain\n${Array.from({ length: 40 }, (_, i) => `Sales thing ${i},Sales`).join("\n")}\n`, "Sales"));
    const ws = findWeaknesses(m, now);
    const groups = SEV_ORDER.flatMap((s) => groupFindings(ws.filter((x) => x.severity === s))).filter((it) => it.kind === "group");
    const g = groups.find((it) => it.kind === "group" && groupFixes(it.items));
    expect(g).toBeDefined();
    if (!g || g.kind !== "group") return;
    const fixes = groupFixes(g.items)!;
    const after = applyFixes(m, fixes);
    expect(after.version).toBe(m.version + 1);
    const left = new Set(findWeaknesses(after, now).map((x) => x.title));
    expect(g.items.filter((x) => left.has(x.title))).toHaveLength(0);
    expect(m.cdes.filter((c) => c.name.startsWith("Sales thing")).every((c) => c.ownerRoleId === null)).toBe(true); // pure
  });
  it("the page asks before applying, and the store applies them as one change", () => {
    const v = readFileSync("src/routes/validate.tsx", "utf8");
    expect(v).toContain('data-testid="finding-group-fix-all"');
    expect(v).toContain('data-testid="finding-group-fix-confirm"');
    expect(readFileSync("src/store/model.ts", "utf8")).toContain("applyFixes: (fs) =>");
  });
});

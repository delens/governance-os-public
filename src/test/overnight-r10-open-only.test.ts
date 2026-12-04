import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { issuesForOwner, ownerFocus } from "../domain/engine/owner-focus";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

describe("Quality: Open only", () => {
  const m = createSeed();
  it("open-only counts per owner equal the owner panel's open issues", () => {
    const owners = [null, ...m.roles.map((r) => r.id)];
    for (const o of owners) expect(issuesForOwner(m, o, true).length, String(o)).toBe(ownerFocus(m, o).issues.length);
  });
  it("Halvard has closed issues, so the toggle changes what an owner sees", () => {
    const withClosed = m.roles.find((r) => issuesForOwner(m, r.id).length > issuesForOwner(m, r.id, true).length);
    expect(withClosed).toBeDefined();
  });
  it("links from the panel and the unowned badge arrive with Open only on; the toggle survives tab and owner changes", () => {
    expect(read("src/routes/missions.tsx")).toContain('search={{ owner: ownerParam(f.ownerRoleId), open: true }} data-testid="owner-issues-link"');
    const q = read("src/routes/dq-issues.tsx");
    expect(q).toContain('search={{ owner: "none", open: true }} data-testid="unowned-issues-link"');
    expect(q).toContain('data-testid="open-only" aria-pressed={openOnly}');
    expect(q).toContain('search: { tab: v, ...(ownerP ? { owner: ownerP } : {}), ...(openOnly ? { open: true as const } : {}) }');
    expect(q).toContain('(!openOnly || i.stage !== "Closed")');
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSeed } from "../domain/seed";
import { issueOwnerOf, issuesForOwner, ownerFocus, ownerFromParam, ownerParam } from "../domain/engine/owner-focus";

describe("owner filter on Quality issues", () => {
  const m = createSeed();
  const owners = [null, ...new Set(m.dqIssues.map((i) => issueOwnerOf(m, i)).filter((x): x is string => x !== null))];
  it("every issue sits with exactly one owner group", () => {
    const total = owners.reduce((a, o) => a + issuesForOwner(m, o).length, 0);
    expect(total).toBe(m.dqIssues.length);
  });
  it("the open issues on Quality filtered by owner are the panel's open issues", () => {
    for (const o of owners) {
      expect(issuesForOwner(m, ownerFromParam(ownerParam(o)), true).map((i) => i.id)).toEqual(ownerFocus(m, o).issues.map((i) => i.id));
    }
  });
  it("Halvard: the three unowned issues", () => {
    expect(issuesForOwner(m, null, true).map((i) => i.id).sort()).toEqual(["DQ-1042", "DQ-1046", "DQ-1050"]);
  });
  it("an issue's own owner wins over the data element owner", () => {
    const i = m.dqIssues.find((x) => x.cdeId && m.cdes.find((c) => c.id === x.cdeId)?.ownerRoleId)!;
    const other = m.roles.find((r) => r.id !== issueOwnerOf(m, i))!.id;
    expect(issueOwnerOf(m, { ...i, ownerRoleId: other })).toBe(other);
  });
  it("the page and the panel carry the links", () => {
    const q = readFileSync(join(process.cwd(), "src/routes/dq-issues.tsx"), "utf8");
    expect(q).toContain('data-testid="issue-owner-filter"');
    expect(q).toContain('data-testid="unowned-issues-link"');
    expect(readFileSync(join(process.cwd(), "src/routes/missions.tsx"), "utf8")).toContain('data-testid="owner-issues-link"');
  });
});

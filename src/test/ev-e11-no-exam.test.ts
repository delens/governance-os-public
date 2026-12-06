import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const src = (p: string) => readFileSync(`src/${p}`, "utf8");

describe("evening E11: the diagnostic shows no level names above the options before an answer", () => {
  it("the quick diagnostic prints a level name only once the situation has an answer", () => {
    const s = src("routes/try.tsx");
    expect(s).toContain('{answers[current.id] !== undefined && <span className="block text-xs font-medium text-muted-foreground" data-testid="level-name">');
    expect(s).not.toMatch(/<span className="block text-xs font-medium text-muted-foreground">\{MATURITY_LEVELS/);
  });
  it("the full diagnostic does the same", () => {
    const s = src("routes/assess.tsx");
    expect(s).toContain('{m.answers[current.id] != null && <span className="block text-xs font-medium text-muted-foreground" data-testid="level-name">');
    expect(s).not.toMatch(/<span className="block text-xs font-medium text-muted-foreground">\{MATURITY_LEVELS/);
  });
});

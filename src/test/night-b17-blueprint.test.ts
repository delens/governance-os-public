import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("night round B17: Blueprint on a phone does not list its sections twice", () => {
  it("the contents list shows from lg up; the open-all control stays", () => {
    const s = readFileSync("src/routes/implement.tsx", "utf8");
    expect(s).toMatch(/className="hidden lg:block" data-testid="bp-contents"/);
    expect(s).toContain('"Open all sections"');
  });
});

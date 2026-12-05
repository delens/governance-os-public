import { describe, expect, it } from "vitest";
import { createSeed } from "@/domain/seed";
import { buildReport } from "@/domain/engine/report";

describe("evening E5: pack decisions say what was delivered, by whom, and who can sign it off", () => {
  it("names the mission, the owner and an eligible reviewer", () => {
    const d = buildReport(createSeed()).decisions.filter((x) => x.what.startsWith("Sign off"));
    expect(d.length).toBe(2);
    expect(d[0]!.what).toMatch(/^Sign off “Deploy quality operations” \(Trust the data\): .+ marked it done with evidence; approve it or send it back$/);
    expect(d[0]!.who).toMatch(/^Any named person other than the owner, for example .+\(.+\)$/);
    expect(d.every((x) => !x.who.includes("A reviewer other than the owner"))).toBe(true);
  });
});

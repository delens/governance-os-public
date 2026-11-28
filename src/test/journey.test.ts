import { describe, expect, it } from "vitest";
import { computeJourney } from "@/domain/engine/journey";
import { createBlankModel } from "@/domain/engine/from-answers";
import { createSeed } from "@/domain/seed";
import type { ModelState } from "@/domain/types";
import { GLOSSARY, PAGE_GUIDE } from "@/domain/guide";

// Built from pieces so the forbidden words never appear verbatim in the source.
const BANNED = new RegExp(["da" + "ma", "dm" + "bok", "cd" + "mp", "bc" + "bs", "ban" + "k", "financial" + " services"].join("|"), "i");

describe("guided journey", () => {
  it("starts a blank model at the diagnostic with nothing done", () => {
    const j = computeJourney(createBlankModel());
    expect(j.doneCount).toBe(0);
    expect(j.percent).toBe(0);
    expect(j.next?.id).toBe("diagnose");
  });

  it("moves to the next step as the model fills in", () => {
    const m = createBlankModel();
    for (const q of m.questions) m.answers[q.id] = 2;
    const j = computeJourney(m);
    expect(j.steps[0]?.done).toBe(true);
    expect(j.next?.id).toBe("owners");
  });

  it("needs both roadmap and blueprint to be opened before the last step is done", () => {
    const m = createSeed();
    m.runs.push({ id: "r", scenarioId: "sc-a", date: "", modelVersion: 1, choices: {}, result: { score: 50, outcome: "Resolved" } } as unknown as ModelState["runs"][number]);
    expect(computeJourney(m, ["/roadmap"]).steps.at(-1)?.done).toBe(false);
    expect(computeJourney(m, ["/roadmap", "/implement"]).steps.at(-1)?.done).toBe(true);
  });

  it("counts a process as owned only when its accountable role has a holder", () => {
    const m = createSeed();
    const first = m.processes[0]!;
    m.raci[first.id] = { "r-cdo": "A" };
    m.roles.find((r) => r.id === "r-cdo")!.holder = null;
    const before = computeJourney(m).steps[1]!.status;
    m.roles.find((r) => r.id === "r-cdo")!.holder = "Someone";
    const after = computeJourney(m).steps[1]!.status;
    expect(before).not.toBe(after);
  });
});

describe("help content", () => {
  it("has a guide for every in-app page and unique glossary ids", () => {
    for (const p of ["/assess", "/missions", "/design", "/configure", "/catalog", "/dq-issues", "/protect", "/change", "/roadmap", "/simulate", "/validate", "/implement", "/glossary"]) {
      expect(PAGE_GUIDE[p], p).toBeDefined();
    }
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
  });

  it("only references glossary terms that exist, and keeps banned wording out", () => {
    const ids = new Set(GLOSSARY.map((g) => g.id));
    const text = JSON.stringify([PAGE_GUIDE, GLOSSARY]);
    for (const m of text.matchAll(/\[\[([a-z-]+)/g)) expect(ids.has(m[1]!), m[1]).toBe(true);
    expect(BANNED.test(text)).toBe(false);
  });
});

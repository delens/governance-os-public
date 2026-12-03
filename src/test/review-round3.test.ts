import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { FRAMEWORKS } from "@/domain/frameworks";
import { PAGE_GUIDE } from "@/domain/guide";
import { SCENARIOS } from "@/domain/scenarios";
import { createBlankModel, createSeed, renameLegacyKpis, upgradeModel } from "@/domain/seed";
import { defaultChoices, outcomeLabel, outcomeVariant, simulate } from "@/domain/engine/simulation";

const src = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("round 3: phone layout carry-overs", () => {
  it("report tables become stacked cards on phones and stay tables in print", () => {
    const r = src("routes/report.tsx");
    expect(r).toContain('data-testid="report-cards"');
    expect(r).toContain("space-y-2 sm:hidden print:hidden");
    expect(r).toContain("hidden overflow-x-auto sm:block print:block");
  });
  it("the diagnostic groups questions by mission with collapsible groups on phones", () => {
    const a = src("routes/assess.tsx");
    expect(a).toContain('data-testid="diag-group"');
    expect(a).toContain("aria-expanded={isOpen}");
    expect(a).toContain('"hidden sm:grid"');
  });
});

describe("round 3: regulatory wording", () => {
  it("NIS2 names entity categories, Annex II and the 24h / 72h / one-month reporting steps", () => {
    const b = FRAMEWORKS["nis2"]!.blurb;
    for (const s of ["essential", "important", "Annex II", "Article 21", "Article 23", "24 hours", "72 hours", "one month", "18 October 2024"]) expect(b).toContain(s);
  });
  it("catalogue help says NIS2 applies to organisations, not single systems", () => {
    expect(src("routes/catalog.tsx")).toContain("NIS2 applies to organisations, not single systems");
  });
  it("the model-monitoring practice cites AI Act articles 10 and 26, not a vague 'monitoring duties'", () => {
    const g = src("domain/guides/estate2.ts");
    expect(g).toContain("Articles 10 and 26");
    expect(g).not.toContain("Article 10 and monitoring duties");
  });
  it("AI Act dates follow Regulation (EU) 2026/1744", () => {
    const b = FRAMEWORKS["ai-act"]!.blurb;
    expect(b).toContain("2026/1744");
    expect(b).toContain("2 December 2027");
    expect(b).toContain("2 August 2028");
  });
});

describe("round 3: demo data consistency", () => {
  const m = createSeed();
  it("Period-End Date belongs to Finance", () => {
    const c = m.cdes.find((x) => x.id === "cde-period-end")!;
    expect(c.ownerRoleId).toBe("r-fin-owner");
    expect(c.stewardRoleId).toBe("r-fin-steward");
  });
  it("a stock-count issue is not owned by the Sales Data Owner", () => {
    expect(m.dqIssues.find((x) => x.id === "DQ-1025")!.ownerRoleId).not.toBe("r-sales-owner");
  });
  it("KPIs use the app's own words (missions and outputs)", () => {
    expect(m.kpis.some((k) => /knowledge-area|artefact/i.test(k.name))).toBe(false);
    expect(m.kpis.some((k) => k.name === "% mission outputs approved")).toBe(true);
  });
  it("saved models with the old KPI name are renamed, edited names are kept", () => {
    const old = { ...m, kpis: m.kpis.map((k) => (k.id === "k12" ? { ...k, name: "% knowledge-area artefacts approved" } : k)) };
    expect(renameLegacyKpis(old).kpis.find((k) => k.id === "k12")!.name).toBe("% mission outputs approved");
    expect(upgradeModel(old).kpis.find((k) => k.id === "k12")!.name).toBe("% mission outputs approved");
    const edited = { ...m, kpis: m.kpis.map((k) => (k.id === "k12" ? { ...k, name: "Our own KPI" } : k)) };
    expect(renameLegacyKpis(edited)).toBe(edited);
  });
  it("the demo's 90% owned figure matches 27 of 30 CDEs with an owner", () => {
    const owned = m.cdes.filter((c) => c.ownerRoleId).length;
    expect(Math.round((owned / m.cdes.length) * 100)).toBe(90);
  });
});

describe("round 3: stress-test outcomes", () => {
  it("a run closed after the deadline is 'Resolved late', not a plain success", () => {
    expect(outcomeLabel({ outcome: "Resolved", totalHours: 200, deadlineHours: 120 })).toBe("Resolved late");
    expect(outcomeLabel({ outcome: "Resolved", totalHours: 100, deadlineHours: 120 })).toBe("Resolved on time");
    expect(outcomeLabel({ outcome: "Unresolved", totalHours: 50, deadlineHours: 120 })).toBe("Unresolved");
    expect(outcomeVariant({ outcome: "Resolved", totalHours: 200, deadlineHours: 120 })).toBe("outline");
  });
  it("every demo run that resolves past its deadline is labelled late", () => {
    const m = createSeed();
    for (const s of SCENARIOS) {
      const r = simulate(m, s, defaultChoices(s));
      if (r.outcome === "Resolved" && r.totalHours > r.deadlineHours) expect(outcomeLabel(r)).toBe("Resolved late");
    }
  });
  it("runs on an empty model never show a bare dash as the actor", () => {
    const m = createBlankModel();
    for (const s of SCENARIOS) {
      const r = simulate(m, s, defaultChoices(s));
      expect(r.outcome).toBe("Unresolved");
      expect(r.events.some((e) => e.actor === "—")).toBe(false);
    }
  });
  it("pages and toasts use the menu names Stress-test, Review and Blueprint", () => {
    expect(src("routes/simulate.tsx")).not.toContain("weaknesses in Validate");
    expect(src("routes/overview.tsx")).not.toContain(">Simulate →");
    expect(src("routes/export.tsx")).not.toContain("from Implement");
    expect(src("routes/validate.tsx")).not.toContain("Validate the Halvard Group");
  });
});

describe("round 3: own-model wording", () => {
  it("the start page does not tell a person in their own model that they are in the demo", () => {
    const g = PAGE_GUIDE["/overview"]!;
    expect(g.ownPurpose).toBeTruthy();
    expect(g.ownPurpose).not.toMatch(/Halvard|demo/i);
    expect(src("components/gov/help.tsx")).toContain("own && guide.ownPurpose ? guide.ownPurpose : guide.purpose");
  });
});

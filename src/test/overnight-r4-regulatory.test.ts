import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FRAMEWORKS } from "../domain/frameworks";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("regulatory content (checked on EUR-Lex, 4 Dec 2026)", () => {
  const primer = src("src/components/gov/AiActPrimer.tsx");
  it("the AI Act primer covers the amended literacy duty, transparency, deployer duties and processor contracts", () => {
    expect(primer).toContain("AI literacy (Article 4)");
    expect(primer).toContain("no specific level has to be guaranteed");
    expect(primer).toContain("Transparency (Article 50, from 2 August 2026)");
    expect(primer).toContain("Article 26, from 2 December 2027 for Annex III uses");
    expect(primer).toContain("at least six months");
    expect(primer).toContain("fundamental rights impact assessment (Article 27)");
    expect(primer).toContain("GDPR Article 28");
    expect(primer).toContain("https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng");
    expect(primer).not.toContain("so staff understand AI well enough");
  });
  it("framework notes carry the amending regulation and the NIS2 size test", () => {
    expect(FRAMEWORKS["ai-act"]!.blurb).toContain("2026/1744");
    expect(FRAMEWORKS["ai-act"]!.blurb).toContain("Article 50");
    expect(FRAMEWORKS["nis2"]!.blurb).toContain("2003/361/EC");
  });
  it("deployer data duties are not attributed to Article 10 alone", () => {
    expect(src("src/domain/knowledge.ts")).toContain("Art. 26 for deployers");
  });
});

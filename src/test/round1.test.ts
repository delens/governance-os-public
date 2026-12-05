import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { FRAMEWORKS } from "@/domain/frameworks";
import { GLOSSARY } from "@/domain/guide";

const src = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("round 1 review fixes", () => {
  it("states the AI Act dates as amended in 2026", () => {
    const b = FRAMEWORKS["ai-act"]!.blurb;
    for (const s of [
      "2 February 2025",
      "2 August 2025",
      "2 August 2026",
      "2 December 2027",
      "2 August 2028",
      "2026/1744",
    ]) {
      expect(b, s).toContain(s);
    }
    expect(b).not.toMatch(/deferred to 2027–2028/);
    expect(src("components/gov/AiActPrimer.tsx")).not.toContain(
      "EU proposals can still shift dates",
    );
  });

  it("uses the sidebar names as page titles", () => {
    const pairs: [string, string][] = [
      ["routes/simulate.tsx", "Stress-test"],
      ["routes/validate.tsx", "Review"],
      ["routes/implement.tsx", "Blueprint"],
      ["routes/dq-issues.tsx", "Quality"],
    ];
    for (const [file, name] of pairs) {
      const text = src(file);
      expect(text, file).toContain(`{ title: "${name} · Governance OS" }`);
      expect(text, file).toContain(`{ property: "og:title", content: "${name} · Governance OS" }`);
    }
  });

  it("keeps one h1 per page on the blueprint", () => {
    expect(src("routes/implement.tsx")).not.toMatch(/<h1/);
  });

  it("does not promise a social sign-in that is not shown, and names the email code", () => {
    const t = src("routes/signin.tsx");
    expect(t).toContain("socialOn.length > 0 ?");
    expect(t).toContain("6-digit code by email");
    expect(t).toContain("Email me a sign-in link");
  });

  it("public header links About once and the demo once", () => {
    const t = src("components/gov/PublicShell.tsx");
    expect(t.match(/to="\/about"/g)?.length).toBe(2);
    expect(t).not.toContain("Open the demo");
    expect(t).toContain("Try the demo");
  });

  it("keeps wide content scrolling inside its box on phones", () => {
    expect(src("routes/configure.tsx")).toContain(
      "grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[240px_minmax(0,1fr)]",
    );
    expect(src("routes/report.tsx")).toContain("overflow-x-auto sm:block print:block print:overflow-visible");
  });

  it("labels the certified switch for screen readers", () => {
    expect(src("routes/design.tsx")).toContain("aria-label={`Certified: ${c.name}`}");
  });

  it("glossary entry for the AI Act gives the current high-risk dates", () => {
    const g = GLOSSARY.find((x) => x.id === "eu-ai-act");
    expect(g?.more).toContain("2 December 2027");
  });
});

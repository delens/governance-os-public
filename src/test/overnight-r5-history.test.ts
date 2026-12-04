import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed } from "../domain/seed";
import { changeLogCsv, changesMd, changesSince, csvCell, diffModels } from "../domain/engine/audit";
import { documentHistory } from "../domain/engine/documents";
import { buildBlueprint } from "../domain/engine/blueprint";
import { useGov } from "../store/model";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("change log export", () => {
  it("writes one CSV row per entry with a header", () => {
    const m = createSeed();
    const rows = changesSince(m, "2000-01-01");
    const csv = changeLogCsv(rows);
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("When (UTC),Model version,Kind,Area,Action,Item,Detail");
    expect(lines).toHaveLength(rows.length + 1);
  });
  it("quotes commas and quotes, and neutralises spreadsheet formulas", () => {
    expect(csvCell('a, "b"')).toBe('"a, ""b"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("plain")).toBe("plain");
  });
  it("the Changes tab offers the download", () => {
    expect(src("src/routes/registers.tsx")).toContain("Download CSV");
  });
});

describe("changes since in the blueprint", () => {
  it("adds an appendix after open risks, summarising changes since the last period", () => {
    const bp = buildBlueprint(createSeed());
    expect(bp.sections.at(-1)!.id).toBe("changes");
    expect(bp.sections.at(-2)!.id).toBe("risks");
    expect(bp.sections.at(-1)!.md).toMatch(/^Since Steering committee /);
    expect(bp.sections.at(-1)!.md).toContain("| Date | Area | Action | Item | Detail |");
  });
  it("says so when nothing changed", () => {
    expect(changesMd(createBlankModel())).toMatch(/no change recorded\.$/);
  });
});

describe("document version history", () => {
  it("logs a version change with the old and new version", () => {
    const a = createSeed();
    const b = structuredClone(a);
    const d = b.documents!.find((x) => x.id === "doc-dq-std")!;
    d.version = "1.2";
    expect(diffModels(a, b)[0]!.detail).toMatch(/^version: .+ → 1\.2$/);
  });
  it("collects a document's entries newest first and follows a rename", () => {
    useGov.getState().importModel(createSeed());
    const edit = useGov.getState().edit;
    edit((m) => { m.documents!.find((x) => x.id === "doc-dq-std")!.version = "1.2"; });
    edit((m) => { m.documents!.find((x) => x.id === "doc-dq-std")!.title = "Data quality standard (group)"; });
    const m = useGov.getState().model;
    const h = documentHistory(m, m.documents!.find((x) => x.id === "doc-dq-std")!);
    expect(h).toHaveLength(2);
    expect(h[0]!.detail).toBe("title: Data quality standard → Data quality standard (group)");
    expect(h[1]!.detail).toMatch(/^version: .+ → 1\.2$/);
  });
  it("the demo shows approval history on the records-of-processing export", () => {
    const m = createSeed();
    const ropa = m.documents!.find((x) => x.id === "doc-ropa")!;
    expect(documentHistory(m, ropa).map((e) => e.action)).toContain("approved");
    expect(src("src/routes/registers.tsx")).toContain('data-testid="doc-history"');
  });
});

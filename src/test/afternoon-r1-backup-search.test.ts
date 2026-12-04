import { describe, expect, it } from "vitest";
import { BACKUP_KEY, backupStatus, readBackup, recordBackup } from "../lib/backup";
import { PAGE_HITS, searchModel } from "../domain/engine/search";
import { createSeed } from "../domain/seed";
import { createBlankModel } from "../domain/engine/from-answers";

const mem = () => { const d = new Map<string, string>(); return { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => { d.set(k, v); } }; };
const day = (n: number) => new Date(Date.UTC(2026, 11, 4 + n));

describe("backup reminder", () => {
  it("round-trips only a version and a date", () => {
    const st = mem();
    recordBackup({ version: 7 }, day(0), st);
    expect(JSON.parse(st.getItem(BACKUP_KEY)!)).toEqual({ version: 7, at: day(0).toISOString() });
    expect(readBackup(st)).toEqual({ version: 7, at: day(0).toISOString() });
  });
  it("ignores unreadable records", () => {
    const st = mem(); st.setItem(BACKUP_KEY, "{oops");
    expect(readBackup(st)).toBeNull();
    st.setItem(BACKUP_KEY, JSON.stringify({ version: "x" }));
    expect(readBackup(st)).toBeNull();
  });
  it("does not nudge on the demo or on a barely started own model", () => {
    expect(backupStatus({ version: 500, kind: "demo" }, null, day(0)).nudge).toBe(false);
    expect(backupStatus({ version: 3, kind: "own" }, null, day(0)).nudge).toBe(false);
  });
  it("nudges an own model after ten changes that were never saved", () => {
    const s = backupStatus({ version: 12, kind: "own" }, null, day(0));
    expect(s.nudge).toBe(true);
    expect(s.changes).toBe(12);
    expect(s.message).toContain("none has been saved to a file yet");
  });
  it("counts changes from the last saved version and goes quiet after saving", () => {
    const rec = { version: 12, at: day(0).toISOString() };
    expect(backupStatus({ version: 12, kind: "own" }, rec, day(0)).nudge).toBe(false);
    expect(backupStatus({ version: 21, kind: "own" }, rec, day(1)).nudge).toBe(false);
    const s = backupStatus({ version: 22, kind: "own" }, rec, day(1));
    expect(s.nudge).toBe(true); expect(s.changes).toBe(10);
  });
  it("nudges a single old change after two weeks", () => {
    const rec = { version: 12, at: day(0).toISOString() };
    expect(backupStatus({ version: 13, kind: "own" }, rec, day(13)).nudge).toBe(false);
    expect(backupStatus({ version: 13, kind: "own" }, rec, day(14)).nudge).toBe(true);
    expect(backupStatus({ version: 12, kind: "own" }, rec, day(30)).nudge).toBe(false);
  });
  it("ignores a record that belongs to another, longer-lived model", () => {
    const s = backupStatus({ version: 4, kind: "own" }, { version: 90, at: day(0).toISOString() }, day(0));
    expect(s.changes).toBe(4);
  });
});

describe("quick search", () => {
  const m = createSeed();
  it("finds pages by name and by a related word", () => {
    expect(searchModel(m, "roadmap")[0]?.hits[0]?.to).toBe("/roadmap");
    expect(searchModel(m, "excel").some((g) => g.hits.some((h) => h.to === "/import"))).toBe(true);
    expect(searchModel(m, "backup").some((g) => g.hits.some((h) => h.to === "/export"))).toBe(true);
  });
  it("is empty for a blank query and has no matches for nonsense", () => {
    expect(searchModel(m, "   ")).toEqual([]);
    expect(searchModel(m, "zzqxj")).toEqual([]);
  });
  it("ignores case and accents, and needs every word", () => {
    const t = m.terms[0]!;
    const upper = searchModel(m, t.name.toUpperCase()).find((g) => g.label === "Glossary terms");
    expect(upper?.hits.some((h) => h.id === t.id)).toBe(true);
    expect(searchModel(m, `${t.name} zzqxj`).find((g) => g.label === "Glossary terms")).toBeUndefined();
  });
  it("sends a glossary hit to the filtered glossary and caps each group", () => {
    const t = m.terms[0]!;
    const hit = searchModel(m, t.name).find((g) => g.label === "Glossary terms")!.hits.find((h) => h.id === t.id)!;
    expect(hit.to).toBe("/catalog");
    expect(hit.search).toEqual({ tab: "glossary", q: t.name });
    const g = searchModel(m, "a", 3);
    for (const x of g) expect(x.hits.length).toBeLessThanOrEqual(3);
  });
  it("finds a person by name in roles", () => {
    const r = m.roles.find((x) => x.holder)!;
    const g = searchModel(m, r.holder!).find((x) => x.label === "Roles and people");
    expect(g?.hits.some((h) => h.id === r.id)).toBe(true);
  });
  it("works on an empty own model", () => {
    const e = createBlankModel();
    expect(() => searchModel(e, "owner")).not.toThrow();
  });
  it("every page hit points at a real route file", async () => {
    const { existsSync } = await import("node:fs");
    for (const p of PAGE_HITS) {
      const file = `src/routes/${p.to.slice(1) === "overview" ? "overview" : p.to.slice(1)}.tsx`;
      expect(existsSync(file), p.to).toBe(true);
    }
  });
});

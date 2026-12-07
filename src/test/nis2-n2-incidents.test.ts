import { describe, expect, it } from "vitest";
import { createBlankModel, createSeed, upgradeModel } from "@/domain/seed";
import { buildNordvik } from "@/domain/examples/nordvik";
import { findWeaknesses, healthScore } from "@/domain/engine/validation";
import { regulatoryRisk } from "@/domain/engine/pack";
import { incidentGaps, incidentOverdue, incidentSteps, nis2Overview, stepDue, whenMs } from "@/domain/engine/nis2";
import { registerGapCounts, registerSummary } from "@/domain/engine/register-gaps";
import { exportIncidentsCsv, allRegistersSheets } from "@/domain/engine/sheet-export";
import { applyRegister, normWhen, previewRegister } from "@/domain/engine/register-import";
import { removeSystemFrom } from "@/domain/engine/estate";
import { diffModels } from "@/domain/engine/audit";
import type { Nis2Incident } from "@/domain/types";

const inc = (over: Partial<Nis2Incident> = {}): Nis2Incident => ({ id: "i", title: "Malware", detectedOn: "2026-12-01T08:00", systemIds: ["s-mes"], significant: true, earlyWarningOn: "", notifiedOn: "", finalReportOn: "", ...over });
const at = (s: string) => whenMs(s)!;
const row = (m: ReturnType<typeof createSeed>) => regulatoryRisk(m, Date.now()).find((r) => r.area === "Resilience (NIS2)")!;

describe("NIS2 N2: incident deadlines", () => {
  it("counts 24 hours, 72 hours and one calendar month from detection", () => {
    const i = inc();
    const [e, n, f] = incidentSteps(i, at("2026-12-01T09:00")).map((s) => s.due);
    expect(e).toBe(at("2026-12-02T08:00"));
    expect(n).toBe(at("2026-12-04T08:00"));
    expect(f).toBe(at("2027-01-01T08:00"));
    expect(stepDue(inc({ detectedOn: "2026-01-31T08:00" }), { key: "finalReportOn", label: "", deadline: "", months: 1 })).not.toBeNull();
  });
  it("a significant incident has a gap only once a report is past its deadline and not sent", () => {
    const i = inc();
    expect(incidentGaps(i, at("2026-12-02T07:59"))).toEqual([]);
    expect(incidentGaps(i, at("2026-12-02T08:01"))).toEqual(["the early warning, due within 24 hours of detection"]);
    const sent = inc({ earlyWarningOn: "2026-12-01T12:00" });
    expect(incidentGaps(sent, at("2026-12-03T00:00"))).toEqual([]);
    expect(incidentGaps(sent, at("2026-12-04T09:00"))).toEqual(["the incident notification, due within 72 hours of detection"]);
    expect(incidentOverdue(sent, at("2027-01-02T00:00")).map((s) => s.key)).toEqual(["notifiedOn", "finalReportOn"]);
  });
  it("a report sent late is recorded as late, not as an open gap", () => {
    const i = inc({ earlyWarningOn: "2026-12-03T10:00", notifiedOn: "2026-12-03T10:30" });
    const s = incidentSteps(i, at("2026-12-05T00:00"));
    expect(s.map((x) => x.state)).toEqual(["done-late", "done", "due"]);
    expect(incidentGaps(i, at("2026-12-05T00:00"))).toEqual([]);
  });
  it("a minor incident has no deadlines; it needs its date and its systems", () => {
    const i = inc({ significant: false });
    expect(incidentSteps(i, at("2027-06-01T00:00")).every((s) => s.state === "not-required")).toBe(true);
    expect(incidentGaps(i, at("2027-06-01T00:00"))).toEqual([]);
    expect(incidentGaps(inc({ significant: false, systemIds: [], detectedOn: "" }))).toEqual(["the date and time it was detected", "the systems affected"]);
  });
  it("a plain date counts as the end of that day for a report and the start of the day for detection", () => {
    const i = inc({ detectedOn: "2026-12-01", earlyWarningOn: "2026-12-02" });
    expect(incidentSteps(i, at("2026-12-10T00:00"))[0]!.state).toBe("done");
    expect(incidentSteps(inc({ detectedOn: "2026-12-01", earlyWarningOn: "2026-12-03" }), at("2026-12-10T00:00"))[0]!.state).toBe("done-late");
  });
  it("a report dated before the incident was detected is a gap", () => {
    expect(incidentGaps(inc({ earlyWarningOn: "2026-11-30T10:00" }), at("2026-12-01T09:00"))).toEqual(["a date for the early warning after the incident was detected"]);
  });
});

describe("NIS2 N2: the register feeds the light and the counts", () => {
  it("an overdue significant incident turns NIS2 red and is one gap on the Registers tab, the report and the blueprint counts", () => {
    const m = buildNordvik(createBlankModel());
    expect(row(m).light).toBe("green");
    m.nis2Incidents = [...(m.nis2Incidents ?? []), inc({ id: "late", title: "Ransomware at the plant", detectedOn: "2026-01-10T08:00", systemIds: ["s-wms"] })];
    const r = row(m);
    expect(r.light).toBe("red");
    expect(r.what).toContain("Significant incident past a reporting deadline: Ransomware at the plant (early warning, incident notification, final report).");
    expect(registerGapCounts(m).incidents).toBe(1);
    expect(registerSummary(m).find((x) => x.register === "NIS2 incidents")!.openGaps).toBe(1);
    expect(nis2Overview(m).overdueIncidents).toBe(1);
    expect(findWeaknesses(m).some((w) => w.title.includes("Ransomware at the plant"))).toBe(true);
  });
  it("sending the reports clears the light again", () => {
    const m = buildNordvik(createBlankModel());
    m.nis2Incidents = [inc({ title: "Old one", detectedOn: "2026-01-10T08:00", systemIds: ["s-wms"], earlyWarningOn: "2026-01-10T12:00", notifiedOn: "2026-01-12T08:00", finalReportOn: "2026-02-05T08:00" })];
    expect(row(m).light).toBe("green");
    expect(registerGapCounts(m).incidents).toBe(0);
  });
  it("Halvard: one significant incident notified on time and one minor; light stays red only for the plant system; health unchanged at 39", () => {
    const m = createSeed();
    const list = m.nis2Incidents!;
    expect(list.map((i) => i.significant)).toEqual([true, false]);
    expect(incidentSteps(list[0]!).map((s) => s.state)).toEqual(["done", "done", "done"]);
    expect(registerGapCounts(m).incidents).toBe(0);
    expect(row(m).what).not.toContain("reporting deadline");
    expect(row(m).light).toBe("red");
    expect(healthScore(findWeaknesses(m))).toBe(39);
  });
  it("Nordvik stays all green and logs one minor incident", () => {
    const m = buildNordvik(createBlankModel());
    expect(m.nis2Incidents).toHaveLength(1);
    expect(row(m).light).toBe("green");
    expect(registerGapCounts(m).incidents).toBe(0);
  });
  it("an empty model shows no incidents and no fake numbers", () => {
    const m = createBlankModel();
    expect(m.nis2Incidents).toEqual([]);
    const s = registerSummary(m).find((x) => x.register === "NIS2 incidents")!;
    expect([s.entries, s.openGaps, s.headline]).toEqual([0, 0, "No incidents recorded"]);
    expect(nis2Overview(m).light).toBe("none");
  });
  it("a saved demo from before the register gets the seeded incidents; an example gets none", () => {
    const old = createSeed() as Partial<ReturnType<typeof createSeed>>;
    delete old.nis2Incidents;
    expect(upgradeModel(old as never).nis2Incidents).toHaveLength(2);
  });
  it("deleting a system removes it from the incidents that named it", () => {
    const m = createSeed();
    removeSystemFrom(m, "s-plan");
    expect(m.nis2Incidents!.find((i) => i.id === "inc-phishing")!.systemIds).toEqual([]);
  });
  it("the change log names incidents", () => {
    const a = createSeed();
    const b = structuredClone(a);
    b.nis2Incidents![1]!.significant = true;
    expect(diffModels(a, b).some((e) => /Phishing/.test(JSON.stringify(e)))).toBe(true);
  });
});

describe("NIS2 N2: spreadsheet export and import", () => {
  it("exports the same columns the import template reads, with readable dates", () => {
    const csv = exportIncidentsCsv(createSeed());
    expect(csv.split("\r\n")[0]).toContain("Incident,Detected,Systems,Significant,Early warning,Notification,Final report");
    expect(csv).toMatch(/Manufacturing execution \(MES\),yes,\d{4}-\d{2}-\d{2} 13:15/);
    expect(allRegistersSheets(createSeed()).some((s) => s.name === "NIS2 incidents")).toBe(true);
  });
  it("round-trips through the importer, ignoring unknown systems with a warning", () => {
    const m = createSeed();
    const csv = exportIncidentsCsv(m);
    const blank = createSeed();
    blank.nis2Incidents = [];
    const p = previewRegister(blank, "incidents", csv);
    expect(p.items).toHaveLength(2);
    applyRegister(blank, p);
    expect(blank.nis2Incidents!.map((i) => [i.significant, i.detectedOn, i.notifiedOn])).toEqual(m.nis2Incidents!.map((i) => [i.significant, i.detectedOn, i.notifiedOn]));
    const q = previewRegister(createBlankModel(), "incidents", "Incident,Detected,Systems,Significant\nX,01.12.2026 06:40,Nowhere,yes\nY,garbage,,no\n");
    expect((q.items as Nis2Incident[]).map((i) => [i.title, i.detectedOn, i.significant])).toEqual([["X", "2026-12-01T06:40", true], ["Y", expect.any(String), false]]);
    expect(q.warnings.map((w) => w.message).join(" ")).toMatch(/System "Nowhere" is not in the model/);
    expect(q.warnings.map((w) => w.message).join(" ")).toMatch(/Detected "garbage" is not a date and time/);
  });
  it("reads dates in the common shapes", () => {
    expect(normWhen("2026-12-01 06:40")).toBe("2026-12-01T06:40");
    expect(normWhen("1.12.2026 6:40")).toBe("2026-12-01T06:40");
    expect(normWhen("2026-12-01")).toBe("2026-12-01");
    expect(normWhen("")).toBe("");
    expect(normWhen("nope")).toBeNull();
  });
});

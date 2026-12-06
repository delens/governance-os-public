import { registersMd } from "./registers-doc";
import { changesMd } from "./audit";
import type { ModelState } from "../types";
import { overallMaturity, gapList, missionScores, answeredMissionIds } from "./maturity";
import { healthReadiness } from "./health-readiness";
import { findWeaknesses, healthScore } from "./validation";
import { checkRaciRow } from "./raci";
import { kpiCurrent, kpiRag, pctOwned } from "./metrics";
import { roleLabel, getRole, companyLabel, officeLabel } from "./helpers";
import { bandStatus, biasScreen, BIAS_DISCLAIMER, businessRules, cdesWithoutRule, linkBands, rollup, ruleBands, ruleCoveragePct, technicalRules } from "./dq";
import { controlStatus, controlTestingSummary } from "./control-testing";
import { missionCoverage, buildRoadmap, glossaryStats, PHASES } from "./knowledge";
import { ORG_MODELS, ADOPTION_CHECKPOINTS } from "../practice";
import { activityPct } from "./practice";
import { effectiveArtefact } from "./delivery";
import { aiRulesCoverage, toolNamesFor } from "./ai-rules";
import { KNOWLEDGE_AREAS } from "../knowledge";
import { outcomeLabel } from "./simulation";

export interface BlueprintSection { id: string; title: string; md: string }
export interface Blueprint { title: string; subtitle: string; sections: BlueprintSection[] }

const table = (head: string[], rows: (string | number)[][]) =>
  [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map((c) => String(c).replace(/\s*[\r\n]+\s*/g, " ").replace(/\|/g, "/")).join(" | ")} |`)].join("\n");

/** The opening line's figures: maturity only once something is answered, health only once the model can be scored (as on Overview, the pack and the report). */
function headline(m: ModelState, health: number): string {
  const n = answeredMissionIds(m).length;
  const r = healthReadiness(m);
  const mat = n === 0 ? "has not been assessed yet" : `has an overall maturity of **${overallMaturity(m)} / 5**${n < 6 ? ` (${n} of 6 missions assessed)` : ""}`;
  const h = r.scored ? `a model health score of **${health} / 100**` : `no model health score yet (add ${r.missing.join(" and ")} first)`;
  return `${mat}, and ${n === 0 ? "has " : ""}${h}`;
}

export function buildBlueprint(m: ModelState, now = Date.now()): Blueprint {
  const ws = findWeaknesses(m, now);
  const health = healthScore(ws);
  const gaps = gapList(m);
  const last = m.runs[m.runs.length - 1];
  const crit = ws.filter((w) => w.severity === "critical");
  const high = ws.filter((w) => w.severity === "high");
  const sections: BlueprintSection[] = [
    { id: "exec", title: "1. Executive summary", md: [
      `${companyLabel(m)}'s governance operating model (version ${m.version}) ${headline(m, health)}.`,
      `${pctOwned(m)}% of the ${m.cdes.length} critical data elements have a named owner. ${crit.length} critical and ${high.length} high weaknesses remain open.`,
      last ? `The most recent stress-test scored ${last.result.score}/100 (${outcomeLabel(last.result).toLowerCase()}, ${last.result.totalHours}h vs ${last.result.deadlineHours}h deadline).` : "No stress-test has been run yet.",
      "Top priorities:", ...ws.slice(0, 5).map((w) => `- ${w.title} — ${w.fix}`),
    ].join("\n\n") },
    { id: "model", title: "2. Operating model", md: [
      table(["Body", "Type", "Reports to", "Cadence", "Members"], m.bodies.map((b) => [b.name, b.type, m.bodies.find((x) => x.id === b.parentId)?.name ?? "Board", b.cadence ?? "—", b.members])),
      "### Roles",
      table(["Role", "Body", "Holder", "Availability", "Backup"], m.roles.map((r) => [r.name, m.bodies.find((b) => b.id === r.bodyId)?.name ?? "", r.holder ?? "VACANT", `${r.capacity}%`, r.backupRoleId ? getRole(m, r.backupRoleId)?.name ?? "" : "—"])),
    ].join("\n\n") },
    { id: "raci", title: "3. RACI", md: m.processes.map((p) => {
      const row = m.raci[p.id] ?? {};
      const by = (v: string) => Object.entries(row).filter(([, x]) => x === v).map(([k]) => getRole(m, k)?.name ?? k).join(", ") || "—";
      return `- **${p.name}** — A: ${by("A")}; R: ${by("R")}; C: ${by("C")}; I: ${by("I")} _(${checkRaciRow(m, p.id).status})_`;
    }).join("\n") },
    { id: "rights", title: "4. Decision rights", md: table(["Decision", "Owner", "Escalation", "Threshold"], m.decisionRights.map((d) => [d.decision, roleLabel(m, d.ownerRoleId), roleLabel(m, d.escalationRoleId), d.threshold])) },
    { id: "procedures", title: "5. Procedures", md: m.workflows.map((w) => `### ${w.name}\n\n` + w.steps.map((s, i) => `${i + 1}. ${s.name} — ${roleLabel(m, s.roleId)}, SLA ${s.slaHours}h${s.escalationRoleId ? `, escalate to ${getRole(m, s.escalationRoleId)?.name} after ${s.escalateAfterHours ?? s.slaHours}h` : ", no escalation"}`).join("\n")).join("\n\n") },
    { id: "controls", title: "6. Controls & KPIs", md: [
      table(["Control", "Type", "Frequency", "Owner", "Last test"], m.controls.map((c) => [c.name, c.type, c.frequency, roleLabel(m, c.ownerRoleId), controlStatus(c).label])),
      table(["KPI", "Current", "Target", "RAG"], m.kpis.map((k) => [k.name, `${kpiCurrent(m, k)} ${k.unit}`, `${k.target} ${k.unit}`, kpiRag(m, k).toUpperCase()])),
    ].join("\n\n") },
    { id: "dq-rules", title: "7. Data quality rule inventory", md: [
      `Business rules say what good data means and have a business owner; technical rules implement them at field and system level, and the business result is the weakest technical result. Levels are target / acceptable / minimum: green at or above acceptable, amber below it, red below the minimum (ISO 8000-8: state the scale and how each measure is calculated). ${businessRules(m).length} business rules, ${technicalRules(m).length} technical rules; ${ruleCoveragePct(m)}% of CDEs are covered by at least one rule.`,
      table(["Business rule", "Dimension", "Business owner", "Levels (T / A / M)", "CDE (levels)", "Result", "Status"], businessRules(m).map((r) => {
        const ru = rollup(m, r);
        const st = r.links.length ? r.links.map((l) => bandStatus(ru.passRate, linkBands(r, l))) : [bandStatus(ru.passRate, ruleBands(r))];
        const worst = st.includes("red") ? "RED" : st.includes("amber") ? "AMBER" : "GREEN";
        return [
          r.name, r.dimension, roleLabel(m, r.ownerRoleId ?? null),
          `${r.target} / ${r.acceptable} / ${r.threshold}%`,
          r.links.map((l) => { const b = linkBands(r, l); return `${m.cdes.find((c) => c.id === l.cdeId)?.name ?? l.cdeId} (${b.target} / ${b.acceptable} / ${b.minimum}%)`; }).join(", ") || "not linked",
          `${ru.passRate}%${ru.rolledUp ? ` (from ${ru.from.length} technical)` : ""}`,
          worst,
        ];
      })),
      technicalRules(m).length ? table(["Technical rule", "Implements", "System", "Field", "Expression", "Technical owner", "Pass"], technicalRules(m).map((r) => [
        r.name, m.dqRules.find((x) => x.id === r.implementsRuleId)?.name ?? "not linked", m.systems.find((s) => s.id === r.systemId)?.name ?? "no system",
        r.field || "—", r.expression || "—", roleLabel(m, r.technicalOwnerRoleId ?? null), `${r.passRate}%`,
      ])) : "No technical rules yet: each business rule is measured directly.",
      cdesWithoutRule(m).length ? `CDEs without a rule: ${cdesWithoutRule(m).map((c) => c.name).join(", ")}.` : "Every CDE has at least one rule.",
    ].join("\n\n") },
    { id: "ai", title: "8. AI data governance", md: [
      table(["Dataset", "System", "Attribute", "Ratio", "Screen", "Documented"], m.aiDatasets.map((d) => { const b = biasScreen(d); return [d.name, d.system, d.protectedAttribute, b.ratio ?? "n/a", b.flagged ? "Examine" : "No flag", d.documented ? "Yes" : "No"]; })),
      `_${BIAS_DISCLAIMER}_`,
    ].join("\n\n") },
    { id: "artefacts", title: "9. Governance output register", md: table(["Output", "Status in this model"], [
      ["Data governance policy and standards", `${effectiveArtefact(m, "gov-policy")} · decision practice ${missionScores(m).find((x) => x.missionId === "decide")?.score ?? 0} / 5`],
      ["Governance bodies and terms of reference", `${m.bodies.length} bodies with cadence and mandate`],
      ["Roles and responsibilities (RACI)", `${m.processes.filter((p) => checkRaciRow(m, p.id).status === "OK").length} of ${m.processes.length} processes clean`],
      ["Decision rights register", `${m.decisionRights.length} decisions with escalation`],
      ["CDE inventory with owners and stewards", `${m.cdes.length} CDEs; ${pctOwned(m)}% owned; ${m.cdes.filter((c) => c.stewardRoleId).length} with a steward`],
      ["Business glossary", `${glossaryStats(m).approved} of ${glossaryStats(m).total} terms approved`],
      ["DQ rule inventory", `${businessRules(m).length} business and ${technicalRules(m).length} technical rules; ${ruleCoveragePct(m)}% CDE coverage`],
      ["DQ issue log", `${m.dqIssues.filter((i) => i.stage !== "Closed").length} open of ${m.dqIssues.length}`],
      ["Lineage documentation", `${m.cdes.filter((c) => c.lineageCoverage >= 80).length} of ${m.cdes.length} CDEs at ≥ 80% coverage`],
      ["Control framework", `${m.controls.length} controls (${m.controls.filter((c) => c.type === "preventive").length} preventive, ${m.controls.filter((c) => c.type === "detective").length} detective, ${m.controls.filter((c) => c.type === "corrective").length} corrective); last tests: ${controlTestingSummary(m).effective} effective, ${controlTestingSummary(m).partly} partly effective, ${controlTestingSummary(m).failing} not effective, ${controlTestingSummary(m).overdue} overdue, ${controlTestingSummary(m).untested} not tested`],
      ["AI dataset documentation", `${m.aiDatasets.filter((d) => d.documented).length} of ${m.aiDatasets.length} datasets documented`],
    ]) },
    { id: "roadmap", title: "10. 30/60/90 day roadmap", md: [
      "### Days 0–30: close critical gaps", ...(crit.length ? crit.map((w) => `- ${w.fix} (${w.title})`) : ["- No critical weaknesses open."]),
      "### Days 31–60: strengthen accountability and timeliness", ...(high.length ? high.slice(0, 8).map((w) => `- ${w.fix} (${w.title})`) : ["- No high weaknesses open."]),
      "### Days 61–90: lift maturity", ...(gaps.length ? gaps.slice(0, 5).map((g) => `- ${g.domain}: ${g.action}`) : ["- All maturity targets met."]),
    ].join("\n") },
    { id: "areas", title: "11. Mission coverage", md: [
      "Coverage combines assessed practice (50%) with approved outputs (30%) and practice progress (20%).",
      table(["Mission", "Practice / target", "Outputs", "Progress", "Coverage", "Status"], missionCoverage(m).map((a) => [a.mission.name, a.assessed ? `${a.maturity} / ${a.target}` : "Not started", `${a.artefactPct}%`, `${a.activityPct}%`, `${a.coverage}%`, a.status])),
    ].join("\n\n") },
    { id: "catalog", title: "12. Business glossary & lineage", md: (() => {
      const g = glossaryStats(m, now);
      const manual = (m.flows ?? []).filter((f) => f.mode === "Manual");
      const sys = (id: string) => m.systems.find((x) => x.id === id)?.name ?? id;
      return [
        `${g.approved} of ${g.total} glossary terms are approved (${g.review} in review, ${g.draft} draft, ${g.deprecated} deprecated); ${g.overdue} approved terms are past their review date. ${g.cdeLinkedPct}% of CDEs implement an approved term.`,
        `The lineage map documents ${m.systems.length} systems and ${m.flows.length} flows; ${m.flows.filter((f) => f.controlled).length} flows run a reconciliation control.`,
        manual.length ? "Manual flows to automate:\n" + manual.map((f) => `- ${sys(f.from)} → ${sys(f.to)} (${f.controlled ? "controlled" : "no control"})`).join("\n") : "No manual flows.",
      ].join("\n\n");
    })() },
    { id: "plan", title: "13. Twelve-month roadmap", md: (() => {
      const items = buildRoadmap(m);
      return items.length ? PHASES.map((p) => [`### ${p}`, ...items.filter((i) => i.phase === p).map((i) => `- ${i.area}: ${i.title} (owner: ${getRole(m, i.ownerRoleId)?.name ?? "—"})`)].join("\n")).join("\n\n") : "All targets met and outputs approved.";
    })() },
    { id: "policies", title: "14. Policy & standards library", md: table(["Policy / standard", "Area", "Key statement"], KNOWLEDGE_AREAS.map((a) => [a.policy.title, a.name, a.policy.statements[0] ?? ""])) },
    { id: "orgchange", title: "15. Organisation, change and ethics", md: (() => {
      const org = ORG_MODELS.find((o) => o.id === (m.orgModel ?? "federated"));
      const adopt = ADOPTION_CHECKPOINTS.map((c) => `- ${c.name}: ${m.adoption?.[c.id] ?? 1} / 5`).join("\n");
      const comms = (m.commsPlan ?? []).map((c) => `- ${c.audience} (${c.status}): ${c.message}`);
      const rules = m.aiRules ?? [];
      const aiRules = rules.length
        ? [`${aiRulesCoverage(m, now)}% of sources have an owner, a decision and a review in the last 12 months.`, table(["Source", "Sensitivity", "AI permission", "Owner", "Approved tools", "Conditions", "Logged", "Last reviewed"], rules.map((r) => [r.source, r.sensitivity, r.permission ?? "No decision", getRole(m, r.ownerRoleId)?.name ?? "—", toolNamesFor(m, r) || "—", r.conditions || "—", r.logged ? "Yes" : "No", r.reviewed ?? "Never"]))].join("\n\n")
        : "No AI data usage rules recorded.";
      const eth = (m.ethicsReviews ?? []).map((r) => `- ${r.title} — ${r.status}. ${r.purpose}`);
      return [
        `**Organisation model:** ${org?.name ?? "—"}. ${org?.summary ?? ""}`,
        "### Communication plan", comms.length ? comms.join("\n") : "No communication activities recorded.",
        "### Adoption checkpoints", adopt,
        "### Ethics reviews", eth.length ? eth.join("\n") : "No ethics reviews recorded.",
        "### AI data usage rules", aiRules,
        `Practice progress across all missions: ${activityPct(m)}%.`,
      ].join("\n\n");
    })() },
    { id: "registers", title: "16. Registers: master data, records, retention, reports, contracts and exceptions", md: registersMd(m) },
    { id: "risks", title: "17. Open risks", md: ws.length ? table(["Severity", "Weakness", "Governance impact"], ws.map((w) => [w.severity.toUpperCase(), w.title, w.impact])) : "No open risks." },
    { id: "changes", title: "18. Changes since the last period", md: changesMd(m, now) },
  ];
  return { title: "Data Governance Operating Model Blueprint", subtitle: `${companyLabel(m)} · ${officeLabel(m)} · model v${m.version} · ${new Date(now).toISOString().slice(0, 10)}`, sections };
}

export function blueprintMarkdown(b: Blueprint): string {
  return [`# ${b.title}`, `_${b.subtitle}_`, ...b.sections.map((s) => `## ${s.title}\n\n${s.md}`)].join("\n\n");
}

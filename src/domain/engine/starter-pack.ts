import type { DataElement, ModelState, Process } from "../types";
import { MISSIONS } from "../missions";
import { missionScores } from "./maturity";

/** Starter processes and critical data per area, generic for a mid-size manufacturer or distributor. */
interface Pack { processes: Omit<Process, "id">[]; cdes: Pick<DataElement, "name" | "domain">[] }

const PACKS: Record<string, Pack> = {
  decide: {
    processes: [
      { name: "Data ownership assignment", description: "Name an owner for each critical data element and record the decision.", regulatory: false },
      { name: "Data decision escalation", description: "Route a disputed data decision to the owner, then to the data council.", regulatory: false },
    ],
    cdes: [{ name: "Customer master record", domain: "Customer" }, { name: "Item master (part number)", domain: "Supply Chain" }],
  },
  trust: {
    processes: [
      { name: "Data quality issue management", description: "Log, triage, fix and close data quality issues with a named owner.", regulatory: false },
      { name: "Data quality rule review", description: "Agree each rule's levels with the business owner and review them every quarter.", regulatory: false },
    ],
    cdes: [{ name: "Item master (part number)", domain: "Supply Chain" }, { name: "Supplier payment terms", domain: "Finance" }, { name: "Unit of measure", domain: "Operations" }],
  },
  know: {
    processes: [
      { name: "Business glossary upkeep", description: "Propose, review and approve business terms with their owner.", regulatory: false },
      { name: "Critical data identification", description: "Decide which data elements are critical and record why.", regulatory: false },
    ],
    cdes: [{ name: "Customer master record", domain: "Customer" }, { name: "Bill of materials", domain: "Operations" }],
  },
  protect: {
    processes: [
      { name: "Personal data processing record", description: "Keep the record of processing activities up to date with each change.", regulatory: true },
      { name: "Access review", description: "Owners confirm who can read and change sensitive data twice a year.", regulatory: false },
    ],
    cdes: [{ name: "Employee personal data", domain: "HR" }, { name: "Customer contact details", domain: "Customer" }],
  },
  estate: {
    processes: [
      { name: "System and data flow inventory", description: "List the systems that hold critical data and the flows between them.", regulatory: false },
      { name: "Backup and restore test", description: "Prove each critical system can be restored, and record the result.", regulatory: false },
    ],
    cdes: [{ name: "Item master (part number)", domain: "Supply Chain" }, { name: "Production order", domain: "Operations" }],
  },
  stick: {
    processes: [
      { name: "Data governance onboarding", description: "Introduce new owners and stewards to their duties in their first month.", regulatory: false },
      { name: "Data governance health review", description: "Review the measures and open issues with the data council every month.", regulatory: false },
    ],
    cdes: [{ name: "Customer master record", domain: "Customer" }],
  },
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The assessed area with the largest gap to its target; ties go to the lower score. Undefined when nothing is answered. */
export function weakestMission(m: ModelState): { id: string; name: string; score: number; target: number } | undefined {
  const answered = Object.keys(m.answers ?? {}).length;
  if (!answered) return undefined;
  const scored = missionScores(m).filter((s) => s.score > 0);
  const w = [...scored].sort((a, b) => (b.target - b.score) - (a.target - a.score) || a.score - b.score)[0];
  if (!w) return undefined;
  return { id: w.missionId, name: MISSIONS.find((x) => x.id === w.missionId)?.name ?? w.domain, score: w.score, target: w.target };
}

export function starterPackFor(missionId: string): Pack | undefined { return PACKS[missionId]; }

/** Offer once, to an own model with answers and no critical data yet. */
export function needsStarterPack(m: ModelState): boolean {
  return m.kind === "own" && !m.starterPackDone && !(m.cdes ?? []).length && !!weakestMission(m);
}

/** Adds the starter processes and critical data for one area. Owners stay empty on purpose: Review asks for them. Returns what was added. */
export function applyStarterPack(m: ModelState, missionId: string): { processes: number; cdes: number } {
  const pack = PACKS[missionId];
  m.starterPackDone = true;
  if (!pack) return { processes: 0, cdes: 0 };
  let processes = 0;
  let cdes = 0;
  for (const p of pack.processes) {
    const id = `p-${slug(p.name)}`;
    if (m.processes.some((x) => x.id === id || x.name === p.name)) continue;
    m.processes.push({ id, ...p });
    m.raci[id] ??= {};
    processes++;
  }
  for (const c of pack.cdes) {
    const id = `cde-${slug(c.name)}`;
    if (m.cdes.some((x) => x.id === id || x.name === c.name)) continue;
    m.cdes.push({ id, ...c, ownerRoleId: null, stewardRoleId: null, regulatoryReports: [], lineageCoverage: 0, certified: false });
    cdes++;
  }
  return { processes, cdes };
}

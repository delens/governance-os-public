/**
 * Outcome missions: the product's information architecture.
 * The internal catalogue in knowledge.ts rolls up into these six jobs-to-be-done.
 */

import { KNOWLEDGE_AREAS } from "./knowledge";

export type MissionId = "decide" | "trust" | "know" | "protect" | "estate" | "stick";

export interface Mission {
  id: MissionId;
  name: string;
  short: string;
  promise: string;
  includes: string;
  href: "/design" | "/dq-issues" | "/catalog" | "/protect" | "/missions" | "/change";
}

export const MISSIONS: Mission[] = [
  {
    id: "decide", name: "Decide & be accountable", short: "Decide",
    promise: "Everyone knows who decides, who is answerable, and how the governance office is organised.",
    includes: "Ownership, decision rights, operating model, policy and roles",
    href: "/design",
  },
  {
    id: "trust", name: "Trust the data", short: "Trust",
    promise: "Numbers used to run the business can be relied on, and when they cannot, the issue is owned.",
    includes: "Quality rules, issues, certification and tolerances",
    href: "/dq-issues",
  },
  {
    id: "know", name: "Know your data", short: "Know",
    promise: "People can find an agreed meaning, see where a figure comes from, and trust that it is current.",
    includes: "Catalogue, glossary, lineage and metadata",
    href: "/catalog",
  },
  {
    id: "protect", name: "Protect & use responsibly", short: "Protect",
    promise: "Sensitive and personal data is protected, and significant uses — including AI — are examined before they go live.",
    includes: "Security, privacy, ethics reviews and AI datasets",
    href: "/protect",
  },
  {
    id: "estate", name: "Run the data estate", short: "Estate",
    promise: "Platforms, pipelines, master records and reports are designed and operated so data is there when it is needed.",
    includes: "Architecture, integration, storage, master and reference data, records and analytics platforms",
    href: "/missions",
  },
  {
    id: "stick", name: "Make it stick", short: "Adopt",
    promise: "The operating model is used in daily work, not only written down.",
    includes: "Change, adoption, communication and programme measures",
    href: "/change",
  },
];

export const missionById = (id: string) => MISSIONS.find((m) => m.id === id);

export const areasForMission = (id: string) => KNOWLEDGE_AREAS.filter((a) => a.missionId === id);

export const missionForArea = (areaId: string) => {
  const a = KNOWLEDGE_AREAS.find((x) => x.id === areaId);
  return a ? missionById(a.missionId) : undefined;
};

export type PlanId = "demo" | "free" | "pro" | "team";

export type Feature =
  | "quick-diagnostic"
  | "overview"
  | "full-diagnostic"
  | "operating-model"
  | "stress-test"
  | "roadmap"
  | "blueprint-export";

const FREE = new Set<Feature>(["quick-diagnostic", "overview"]);

/** Signed-out local demo stays fully usable. Signed-in free users are gated. */
export function canUse(plan: PlanId, feature: Feature): boolean {
  if (plan === "demo" || plan === "pro" || plan === "team") return true;
  return FREE.has(feature);
}

export function parsePlan(value: string | null | undefined): Exclude<PlanId, "demo"> {
  if (value === "pro" || value === "team") return value;
  return "free";
}

export function planLabel(plan: PlanId): string {
  if (plan === "demo") return "Demo";
  if (plan === "pro") return "Pro";
  if (plan === "team") return "Team";
  return "Free";
}

export function featureForPath(pathname: string): Feature | null {
  if (pathname === "/" || pathname === "/overview") return "overview";
  if (pathname === "/assess") return "quick-diagnostic";
  if (pathname === "/simulate") return "stress-test";
  if (pathname === "/roadmap") return "roadmap";
  if (pathname === "/implement" || pathname === "/export") return "blueprint-export";
  if (
    pathname === "/design"
    || pathname === "/ai-rules"
    || pathname === "/missions"
    || pathname === "/configure"
    || pathname === "/catalog"
    || pathname === "/dq-issues"
    || pathname === "/protect"
    || pathname === "/change"
    || pathname === "/validate"
  ) return "operating-model";
  return null;
}

export const FEATURE_COPY: Record<Feature, { title: string; body: string }> = {
  "quick-diagnostic": { title: "Quick diagnostic", body: "Ten workplace situations and a starting plan — included on the Free plan." },
  overview: { title: "Overview", body: "A snapshot of current practice and the next best action — included on the Free plan." },
  "full-diagnostic": { title: "Full diagnostic", body: "All eighteen situations, notes, confidence and a deeper 90-day plan are part of Pro." },
  "operating-model": { title: "Operating model", body: "Designing bodies, roles, decision rights, the catalogue and day-to-day controls is part of Pro." },
  "stress-test": { title: "Stress-test", body: "Running scenarios against the model to find bottlenecks is part of Pro." },
  roadmap: { title: "Roadmap", body: "The generated 90-day plan and the twelve-month roadmap are part of Pro." },
  "blueprint-export": { title: "Blueprint and export", body: "Publishing the blueprint and downloading the model are part of Pro." },
};

export const PLAN_FEATURES = {
  free: ["Halvard Group demo overview", "Optional 3-question company check"] as const,
  pro: [
    "Full diagnostic (18 situations)",
    "Operating model design",
    "Stress-test scenarios",
    "Roadmap and 90-day plan",
    "Blueprint and JSON export",
  ] as const,
  team: ["Everything in Pro", "Shared workspaces (coming later)"] as const,
};

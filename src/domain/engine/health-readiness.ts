import type { ModelState } from "../types";

export interface HealthReadiness {
  /** False while the checks would pass only because there is nothing in the model to check. */
  scored: boolean;
  /** What to add first, in plain words. */
  missing: string[];
  /** One sentence for the places that show the score. */
  note: string;
}

/**
 * The review checks what is in the model, so an empty model passes almost everything and would score about 94.
 * A person's own model is scored once it holds at least one governance process and one critical data element.
 * The demo and the completed example always have both.
 */
export function healthReadiness(m: Pick<ModelState, "kind" | "processes" | "cdes">): HealthReadiness {
  if (m.kind !== "own") return { scored: true, missing: [], note: "" };
  const missing: string[] = [];
  if (m.processes.length === 0) missing.push("a governance process");
  if (m.cdes.length === 0) missing.push("a critical data element");
  if (missing.length === 0) return { scored: true, missing, note: "" };
  return { scored: false, missing, note: `Not scored yet: the checks look at what is in your model, and an empty one would score high for no reason. Add ${missing.join(" and ")} first.` };
}

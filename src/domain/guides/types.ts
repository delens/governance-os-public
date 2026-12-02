/** Shared shape for the plain-language guides behind every mission item. */
export type OwnerKey = "cdo" | "lead" | "owner" | "steward" | "custodian" | "dpo" | "infosec" | "ai" | "process";

/**
 * One authored guide. Rows are tuples to keep the content compact:
 * [id, definition, steps, evidence, done-when, owner, references]
 * Evidence strings may end with "|kind,kind" to suggest what to link. References are "frameworkId|where".
 */
export type GuideRow = [
  id: string,
  definition: string,
  steps: string[],
  evidence: string[],
  done: string[],
  owner: OwnerKey,
  refs?: string[],
];

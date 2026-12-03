let seq = 0;
/** Collision-free id for a new record, even when two are created in the same millisecond. */
export function newId(prefix: string): string {
  const rnd = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}-${rnd}`;
}

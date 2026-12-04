import { useEffect, useState } from "react";

/** Reads a ?q= value from the address into a search box, and follows it when it changes (for example from Quick search). */
export function useUrlQuery(fromUrl: string | undefined) {
  const [q, setQ] = useState(fromUrl ?? "");
  useEffect(() => { if (fromUrl !== undefined) setQ(fromUrl); }, [fromUrl]);
  return [q, setQ] as const;
}

/** Keeps a ?q= from the address to at most this many characters. */
export const urlQuery = (s: Record<string, unknown>): { q?: string } => (typeof s["q"] === "string" && s["q"] ? { q: s["q"].slice(0, 80) } : {});

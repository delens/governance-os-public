import { useMemo, useState } from "react";

export type FacetOption = { id: string; label: string };

/** "all", "none" (no owner), or a role id. */
export function matchOwner(id: string | null | undefined, facet: string): boolean {
  if (facet === "all") return true;
  if (facet === "none") return !id;
  return id === facet;
}

export function ownerFacetOptions(
  ids: readonly (string | null | undefined)[],
  roles: readonly { id: string; name: string }[],
): FacetOption[] {
  const used = new Set(ids.filter((x): x is string => Boolean(x)));
  return [
    { id: "all", label: "All owners" },
    { id: "none", label: "No owner" },
    ...roles.filter((r) => used.has(r.id)).map((r) => ({ id: r.id, label: r.name })),
  ];
}

export function matchStatus(value: string | null | undefined, facet: string): boolean {
  if (facet === "all") return true;
  return value === facet;
}

/** Local owner (and optional status) filter, applied before the search box. */
export function useOwnerStatus<T>(
  list: readonly T[],
  getOwner: (x: T) => string | null | undefined,
  getStatus?: (x: T) => string | null | undefined,
) {
  const [owner, setOwner] = useState("all");
  const [status, setStatus] = useState("all");
  const visible = useMemo(
    () => list.filter((x) => matchOwner(getOwner(x), owner) && (!getStatus || matchStatus(getStatus(x), status))),
    [list, getOwner, getStatus, owner, status],
  );
  return { owner, setOwner, status, setStatus, visible };
}

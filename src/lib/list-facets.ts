import { useEffect, useMemo, useState } from "react";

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

/** Keeps a ?owner= from the address to a short string. "none" means no owner, anything else is a role id. */
export const urlOwner = (s: Record<string, unknown>): { owner?: string } => (typeof s["owner"] === "string" && s["owner"] ? { owner: s["owner"].slice(0, 60) } : {});

/** An owner dropdown value that starts from the ?owner= in the address and follows it when it changes. */
export function useOwnerFacet(fromUrl: string | undefined) {
  const [owner, setOwner] = useState(fromUrl ?? "all");
  useEffect(() => { if (fromUrl !== undefined) setOwner(fromUrl); }, [fromUrl]);
  return [owner, setOwner] as const;
}

/** Owner or steward: "none" is no owner, a role id is anyone who owns or stewards it. */
export function matchResponsible(owner: string | null | undefined, steward: string | null | undefined, facet: string): boolean {
  if (facet === "all") return true;
  if (facet === "none") return !owner;
  return owner === facet || steward === facet;
}

/** Dropdown options for an owner-or-steward filter. A role named in the address stays listed even when it owns nothing here. */
export function responsibleOptions(
  items: readonly { ownerRoleId: string | null; stewardRoleId: string | null }[],
  roles: readonly { id: string; name: string }[],
  selected: string,
): FacetOption[] {
  const used = new Set<string>();
  for (const i of items) { if (i.ownerRoleId) used.add(i.ownerRoleId); if (i.stewardRoleId) used.add(i.stewardRoleId); }
  if (selected !== "all" && selected !== "none") used.add(selected);
  return [
    { id: "all", label: "All owners" },
    { id: "none", label: "No owner" },
    ...roles.filter((r) => used.has(r.id)).map((r) => ({ id: r.id, label: r.name })),
  ];
}

/** Local owner (and optional status) filter, applied before the search box. */
export function useOwnerStatus<T>(
  list: readonly T[],
  getOwner: (x: T) => string | null | undefined,
  getStatus?: (x: T) => string | null | undefined,
  ownerFromUrl?: string,
) {
  const [owner, setOwner] = useOwnerFacet(ownerFromUrl);
  const [status, setStatus] = useState("all");
  const visible = useMemo(
    () => list.filter((x) => matchOwner(getOwner(x), owner) && (!getStatus || matchStatus(getStatus(x), status))),
    [list, getOwner, getStatus, owner, status],
  );
  return { owner, setOwner, status, setStatus, visible };
}

import type { ModelState } from "../types";
import type { SheetKind } from "./sheet-import";

export interface NextStep {
  id: string;
  /** One plain sentence: what is left and why it matters. */
  text: string;
  /** Where to do it. A step with `importKind` switches the import page to that kind instead. */
  link?: { label: string; to: string; search?: Record<string, string> };
  importKind?: SheetKind;
}

/**
 * What a person should do next, read from the model as it is right now, after an import.
 * At most four steps, most useful first. Nothing is stored: it always reflects the current model.
 */
export function nextAfterImport(m: ModelState, kind: SheetKind): NextStep[] {
  const steps: NextStep[] = [];
  const cdes = m.cdes, terms = m.terms;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (kind === "cdes") {
    if (terms.length === 0) steps.push({ id: "terms", text: "Import your glossary terms next. A “Data elements” column links each term to the elements you just added.", importKind: "terms" });
    const unowned = cdes.filter((c) => !c.ownerRoleId).length;
    if (unowned > 0) steps.push({ id: "owners", text: `${plural(unowned, "data element has", "data elements have")} no owner. Each critical element needs one accountable role.`, link: { label: "Name owners", to: "/design", search: { tab: "model" } } });
    const thin = cdes.filter((c) => c.lineageCoverage < 60).length;
    if (thin > 0) steps.push({ id: "lineage", text: `${plural(thin, "element has", "elements have")} little documented lineage. Add the systems it moves through.`, link: { label: "Open lineage", to: "/catalog", search: { tab: "lineage" } } });
  } else {
    if (cdes.length === 0) steps.push({ id: "cdes", text: "Import your critical data elements too, so terms can point at them.", importKind: "cdes" });
    const unowned = terms.filter((t) => !t.ownerRoleId).length;
    if (unowned > 0) steps.push({ id: "owners", text: `${plural(unowned, "term has", "terms have")} no owner. A term cannot be approved without one.`, link: { label: "Open the glossary", to: "/catalog", search: { tab: "glossary" } } });
    if (cdes.length > 0) {
      const covered = new Set(terms.filter((t) => t.status === "Approved").flatMap((t) => t.cdeIds));
      const open = cdes.filter((c) => !covered.has(c.id)).length;
      if (open > 0) steps.push({ id: "link", text: `${plural(open, "data element has", "data elements have")} no approved term yet. Approve a term for each one.`, link: { label: "Open the glossary", to: "/catalog", search: { tab: "glossary" } } });
    }
    const drafts = terms.filter((t) => t.status === "Draft").length;
    if (drafts > 0) steps.push({ id: "drafts", text: `${plural(drafts, "term is", "terms are")} still a draft. Move them to review so an owner can approve them.`, link: { label: "Open the glossary", to: "/catalog", search: { tab: "glossary" } } });
  }
  steps.push({ id: "review", text: "Review lists what is still weak in the whole model, with a fix for each.", link: { label: "Open Review", to: "/validate" } });
  // Keep the list short, but never drop the closing Review step.
  return [...steps.slice(0, 3), steps[steps.length - 1]!].filter((s, i, a) => a.findIndex((x) => x.id === s.id) === i);
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { FileDown, Upload } from "lucide-react";
import { PageHeader } from "@/components/gov/ui";
import { download } from "@/lib/gov-utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";
import { nextAfterImport } from "@/domain/engine/after-import";
import { groupNotes, groupSkipped, rowsLabel } from "@/domain/engine/import-notes";
import { UpdateOptIn } from "@/components/gov/UpdateOptIn";
import { EXISTING_REASON, fieldCount } from "@/domain/engine/update-plan";
import { RegisterImportCard } from "@/components/gov/RegisterImportCard";
import { REGISTER_KINDS, type RegisterKind } from "@/domain/engine/register-import";
import { applySheet, previewSheet, SAMPLES, TEMPLATES, type SheetKind } from "@/domain/engine/sheet-import";
import { DOMAINS, type DataElement, type Domain, type GlossaryTerm } from "@/domain/types";
import { toast } from "sonner";

export const Route = createFileRoute("/import")({
  head: () => ({ meta: [
    { title: "Import from a spreadsheet · Governance OS" },
    { name: "description", content: "Bring your existing glossary terms and critical data elements in from Excel or a CSV file." },
    { property: "og:title", content: "Import from a spreadsheet · Governance OS" },
    { property: "og:description", content: "Bring your existing glossary terms and critical data elements in from Excel or a CSV file." },
  ] }),
  component: ImportPage,
});

const KINDS: { id: SheetKind; label: string; columns: string; where: string }[] = [
  { id: "terms", label: "Glossary terms", columns: "Name, Definition, Domain, Owner, Steward, Status, Synonyms, Classification, Review due, Data elements (names separated by ; to link the term to critical data elements already in the model, so import those first)", where: "Catalogue" },
  { id: "cdes", label: "Critical data elements", columns: "Name, Domain, Owner, Steward, Certified, Reports", where: "Operating model" },
];

function ImportPage() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [kind, setKind] = useState<SheetKind>("terms");
  // One chooser for everything that can be imported: the glossary and critical data, then each register.
  const [reg, setReg] = useState<RegisterKind | null>(null);
  const [text, setText] = useState("");
  const [domain, setDomain] = useState<Domain>("Operations");
  const [done, setDone] = useState<{ n: number; kind: SheetKind; roles: number; updated: number } | null>(null);
  const [update, setUpdate] = useState(false);
  const [createRoles, setCreateRoles] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const k = KINDS.find((x) => x.id === kind)!;
  const preview = useMemo(() => (text.trim() ? previewSheet(m, kind, text, domain, new Date(), { update }) : null), [m, kind, text, domain, update]);
  const otherSkipped = preview ? (update ? preview.skipped.length : preview.skipped.filter((x) => x.reason !== EXISTING_REASON).length) : 0;
  const pendingOwner = useMemo(() => {
    const names = new Map((preview?.newRoles ?? []).map((r) => [r.key, r.name]));
    return new Map((preview?.pending ?? []).filter((p) => p.field === "ownerRoleId").map((p) => [p.index, names.get(p.key) ?? ""]));
  }, [preview]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setText(await f.text());
    setDone(null);
    if (file.current) file.current.value = "";
  };
  const apply = () => {
    const upd = update ? preview?.updates.length ?? 0 : 0;
    if (!preview || (!preview.items.length && !upd)) return;
    const n = preview.items.length;
    const roles = createRoles ? preview.newRoles.length : 0;
    edit((x) => { applySheet(x, preview, { createRoles, update }); });
    setDone({ n, kind, roles, updated: upd });
    setText("");
    setCreateRoles(false);
    setUpdate(false);
    toast.success(`${n} ${kind === "terms" ? (n === 1 ? "term" : "terms") : (n === 1 ? "critical data element" : "critical data elements")} added${upd ? `, ${upd} updated` : ""}${roles ? `, ${roles} ${roles === 1 ? "role" : "roles"} created` : ""}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Import from a spreadsheet" desc="Bring the glossary, the list of critical data or a register you already keep in Excel. Paste the table, check the preview, then add it. Nothing is replaced: rows whose name already exists are skipped." />
      <Card>
        <CardHeader className="pb-2"><CardTitle>1. What are you importing?</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="What to import">
            {REGISTER_KINDS.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={reg === x.id} data-testid={`regimport-kind-${x.id}`} onClick={() => { setReg(x.id); setDone(null); }}
                className={cn("order-2 rounded-md border px-3 py-1.5 text-sm", reg === x.id ? "border-primary bg-primary/10 font-semibold text-primary" : "hover:bg-muted")}>{x.label}</button>
            ))}
            {KINDS.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={!reg && kind === x.id} data-testid={`import-kind-${x.id}`} onClick={() => { setKind(x.id); setReg(null); setDone(null); }}
                className={cn("order-1 rounded-md border px-3 py-1.5 text-sm", !reg && kind === x.id ? "border-primary bg-primary/10 font-semibold text-primary" : "hover:bg-muted")}>{x.label}</button>
            ))}
          </div>
          {!reg && (<>
          <p className="text-xs text-muted-foreground">Columns it understands: {k.columns}. Only Name is required; the header row can be in any order. Owners and stewards are matched to your roles by role name or by the person's name.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => download(`governance-os-${kind}-template.csv`, TEMPLATES[kind], "text/csv")}><FileDown className="h-4 w-4" />Download a template</Button>
            <Button size="sm" variant="outline" data-testid="import-sample-download" onClick={() => download(`governance-os-${kind}-sample.csv`, SAMPLES[kind], "text/csv")}><FileDown className="h-4 w-4" />Download a filled sample</Button>
            <Button size="sm" variant="ghost" data-testid="import-sample-try" onClick={() => { setText(SAMPLES[kind]); setDone(null); }}>Try it with the sample</Button>
          </div>
          {kind === "terms" && <p className="text-xs text-muted-foreground">The sample terms point at the sample data elements by name, so import the data elements first to see them linked.</p>}
          </>)}
        </CardContent>
      </Card>
      {reg ? <RegisterImportCard kind={reg} /> : (<>
      <Card>
        <CardHeader className="pb-2"><CardTitle>2. Paste the table, or choose a CSV file</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Label htmlFor="sheet" className="sr-only">Table to import</Label>
          <Textarea id="sheet" data-testid="import-text" value={text} onChange={(e) => { setText(e.target.value); setDone(null); }} rows={8} className="font-mono text-xs"
            placeholder={`Copy the cells in Excel (header row included) and paste here.\n\n${TEMPLATES[kind]}`} />
          <div className="flex flex-wrap items-center gap-3">
            <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            <Button size="sm" variant="outline" onClick={() => file.current?.click()}><Upload className="h-4 w-4" />Choose CSV file</Button>
            <span className="text-xs text-muted-foreground">Domain when a row has none, or one that does not match:</span>
            <Select value={domain} onValueChange={(v) => setDomain(v as Domain)}>
              <SelectTrigger className="h-8 w-40 text-xs" aria-label="Default domain"><SelectValue /></SelectTrigger>
              <SelectContent>{DOMAINS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>
      {done && (
        <Card data-testid="import-done"><CardContent className="p-4 text-sm">
          Added {done.n}{done.updated ? ` and updated ${done.updated}` : ""} {done.kind === "terms" ? "glossary terms as you see them in the Catalogue" : "critical data elements to the Operating model"}.{" "}
          {done.kind === "terms"
            ? <Link to="/catalog" className="font-medium text-primary underline-offset-2 hover:underline">Open the Catalogue →</Link>
            : <Link to="/design" className="font-medium text-primary underline-offset-2 hover:underline">Open the Operating model →</Link>}
          {done.roles > 0 && <> Created {done.roles} {done.roles === 1 ? "role" : "roles"} with no person yet: <Link to="/design" search={{ tab: "roles" }} className="font-medium text-primary underline-offset-2 hover:underline" data-testid="import-roles-link">name the people in Roles →</Link></>}
          <div className="mt-3" data-testid="import-next">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">What to do next</div>
            <ol className="mt-1.5 space-y-1.5">
              {nextAfterImport(m, done.kind).map((st) => (
                <li key={st.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span>{st.text}</span>
                  {st.importKind
                    ? <Button type="button" size="sm" variant="outline" className="h-7 text-xs" data-testid={`import-next-${st.id}`} onClick={() => { setKind(st.importKind!); setDone(null); setText(""); window.scrollTo({ top: 0 }); }}>Import {st.importKind === "terms" ? "terms" : "data elements"}</Button>
                    : st.link && <Link to={st.link.to} {...(st.link.search ? { search: st.link.search } : {})} className="font-medium text-primary underline-offset-2 hover:underline" data-testid={`import-next-${st.id}`}>{st.link.label} →</Link>}
                </li>
              ))}
            </ol>
          </div>
        </CardContent></Card>
      )}
      {preview && (
        <Card data-testid="import-preview">
          <CardHeader className="pb-2"><CardTitle>3. Check and add</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p data-testid="import-summary"><span className="font-semibold">{preview.items.length}</span> to add{preview.updates.length + preview.unchanged > 0 ? <>, <span className="font-semibold">{preview.updates.length}</span> to update{preview.updates.length > 0 ? ` (${fieldCount(preview.updates)} ${fieldCount(preview.updates) === 1 ? "field" : "fields"} changed)` : ""}{update ? "" : " if you turn updating on"}, {preview.unchanged} unchanged</> : null}{otherSkipped ? <>, <span className="font-semibold">{otherSkipped}</span> skipped</> : null}{preview.warnings.length ? <>, <span className="font-semibold">{groupNotes(preview.warnings).length}</span> {groupNotes(preview.warnings).length === 1 ? "note" : "notes"}</> : null}.
              {Object.keys(preview.columns).length > 0 && <span className="text-muted-foreground"> Columns used: {Object.values(preview.columns).join(", ")}.</span>}</p>
            {preview.items.length > 0 && (
              <div className="overflow-x-auto rounded border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-left"><tr><th className="p-2">Name</th>{kind === "terms" && <th className="p-2">Definition</th>}<th className="p-2">Domain</th><th className="p-2">Owner</th>{kind === "terms" ? <th className="p-2">Status</th> : <th className="p-2">Certified</th>}{kind === "terms" && preview.columns.elements && <th className="p-2">Data elements</th>}</tr></thead>
                  <tbody>{preview.items.slice(0, 12).map((it, i) => (
                    <tr key={it.id} className="border-t align-top">
                      <td className="p-2 font-medium">{it.name}</td>
                      {kind === "terms" && <td className="max-w-md p-2 text-muted-foreground">{(it as GlossaryTerm).definition || "—"}</td>}
                      <td className="p-2">{it.domain}</td>
                      <td className={cn("p-2", !it.ownerRoleId && !(createRoles && pendingOwner.has(i)) && "text-destructive")}>{it.ownerRoleId ? m.roles.find((r) => r.id === it.ownerRoleId)?.name : createRoles && pendingOwner.has(i) ? `${pendingOwner.get(i)} (new role)` : "No owner"}</td>
                      <td className="p-2">{kind === "terms" ? (it as GlossaryTerm).status : (it as DataElement).certified ? "Yes" : "No"}</td>
                      {kind === "terms" && preview.columns.elements && <td className="p-2">{(it as GlossaryTerm).cdeIds.map((id) => m.cdes.find((c) => c.id === id)?.name).filter(Boolean).join(", ") || "—"}</td>}
                    </tr>
                  ))}</tbody>
                </table>
                {preview.items.length > 12 && <p className="border-t p-2 text-xs text-muted-foreground">and {preview.items.length - 12} more.</p>}
              </div>
            )}
            {(preview.skipped.length > 0 || preview.warnings.length > 0) && (
              <ul className="max-h-48 space-y-0.5 overflow-auto text-xs" data-testid="import-notes">
                {groupSkipped(preview.skipped).map((g, i) => <li key={`s${i}`} className="text-destructive">Skipped, {rowsLabel(g.rows)}: {g.message}</li>)}
                {groupNotes(preview.warnings).map((g, i) => <li key={`w${i}`} className="text-muted-foreground">{g.message} <span className="whitespace-nowrap">({rowsLabel(g.rows)})</span></li>)}
              </ul>
            )}
            {preview.newRoles.length > 0 && preview.items.length > 0 && (
              <label className="flex items-start gap-2 rounded-md border bg-muted/30 p-3 text-xs" data-testid="import-create-roles">
                <input type="checkbox" className="mt-0.5 h-4 w-4" checked={createRoles} onChange={(e) => setCreateRoles(e.target.checked)} />
                <span>
                  <span className="font-semibold">Also create the {preview.newRoles.length} missing {preview.newRoles.length === 1 ? "role" : "roles"}</span> and assign them as owners or stewards:{" "}
                  {preview.newRoles.slice(0, 6).map((r) => `${r.name} (${r.rows.length} ${r.rows.length === 1 ? "row" : "rows"})`).join(", ")}{preview.newRoles.length > 6 ? ` and ${preview.newRoles.length - 6} more` : ""}.
                  <span className="block text-muted-foreground">Each is named as in your sheet, with no person yet; you name the people in Roles. Leave this off if these names are typos of roles you already have.</span>
                </span>
              </label>
            )}
            <UpdateOptIn testId="import-update" noun={kind === "terms" ? "glossary terms" : "critical data elements"} updates={preview.updates} unchanged={preview.unchanged} on={update} onChange={setUpdate} />
            <Button data-testid="import-apply" disabled={!preview.items.length && !(update && preview.updates.length)} onClick={apply}>
              Add {preview.items.length} {kind === "terms" ? (preview.items.length === 1 ? "term" : "terms") : (preview.items.length === 1 ? "critical data element" : "critical data elements")}{update && preview.updates.length > 0 ? ` and update ${preview.updates.length}` : ""}
              {createRoles && preview.newRoles.length > 0 && ` and ${preview.newRoles.length} ${preview.newRoles.length === 1 ? "role" : "roles"}`}
            </Button>
          </CardContent>
        </Card>
      )}
      </>)}
    </div>
  );
}

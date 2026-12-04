import { Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { FileDown, Upload } from "lucide-react";
import { EXISTING_REASON, fieldCount } from "@/domain/engine/update-plan";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { groupNotes, groupSkipped, rowsLabel } from "@/domain/engine/import-notes";
import { UpdateOptIn } from "@/components/gov/UpdateOptIn";
import { applyRegister, applyRegisterUpdates, previewRegister, REGISTER_KINDS, registerTemplate, type RegisterKind } from "@/domain/engine/register-import";
import { download } from "@/lib/gov-utils";
import { cn } from "@/lib/utils";
import { useGov, useModel } from "@/store/model";

/** Add rows to a Registers list from a spreadsheet. Accepts the files the register exports write. */
export function RegisterImportCard() {
  const m = useModel();
  const edit = useGov((s) => s.edit);
  const [kind, setKind] = useState<RegisterKind>("documents");
  const [text, setText] = useState("");
  const [done, setDone] = useState<{ n: number; updated: number; kind: RegisterKind } | null>(null);
  const [update, setUpdate] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const k = REGISTER_KINDS.find((x) => x.id === kind)!;
  const preview = useMemo(() => (text.trim() ? previewRegister(m, kind, text, { update }) : null), [m, kind, text, update]);
  const otherSkipped = preview ? (kind !== "contracts" && !update ? preview.skipped.filter((x) => x.reason !== EXISTING_REASON).length : preview.skipped.length) : 0;
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setText(await f.text()); setDone(null);
    if (file.current) file.current.value = "";
  };
  const apply = () => {
    const upd = update && kind !== "contracts" ? preview?.updates.length ?? 0 : 0;
    if (!preview || (!preview.items.length && !upd)) return;
    const n = preview.items.length;
    edit((x) => { applyRegister(x, preview); if (upd) applyRegisterUpdates(x, preview); });
    setDone({ n, updated: upd, kind }); setText(""); setUpdate(false);
    toast.success(`${n} ${n === 1 ? "row" : "rows"} added${upd ? `, ${upd} updated` : ""} in ${k.label.toLowerCase()}`);
  };
  return (
    <Card data-testid="regimport-card" id="registers">
      <CardHeader className="pb-2"><CardTitle className="text-sm">Registers: add rows to a list</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">Use the file a register's “Download spreadsheet” button wrote, or the template. Existing names are skipped unless you turn on updating, and an owner, system or data element that is not in the model is left empty with a note. A data contract is set on a flow that already exists and has no contract yet.</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Which register">
          {REGISTER_KINDS.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={kind === x.id} data-testid={`regimport-kind-${x.id}`} onClick={() => { setKind(x.id); setDone(null); }}
              className={cn("rounded-md border px-3 py-1.5 text-sm", kind === x.id ? "border-primary bg-primary/10 font-semibold text-primary" : "hover:bg-muted")}>{x.label}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => download(`governance-os-${k.tab}-template.csv`, "\uFEFF" + registerTemplate(m, kind), "text/csv;charset=utf-8")}><FileDown className="h-4 w-4" />Download a template</Button>
          <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="hidden" data-testid="regimport-file" onChange={(e) => void onFile(e.target.files?.[0])} />
          <Button size="sm" variant="outline" onClick={() => file.current?.click()}><Upload className="h-4 w-4" />Choose CSV file</Button>
        </div>
        <Textarea aria-label="Register table to import" data-testid="regimport-text" value={text} onChange={(e) => { setText(e.target.value); setDone(null); }} rows={5} className="font-mono text-xs" placeholder={`Paste the table here (header row included).\n\n${registerTemplate(m, kind)}`} />
        {preview && (
          <div className="space-y-2" data-testid="regimport-preview">
            <p data-testid="regimport-summary"><span className="font-semibold">{preview.items.length}</span> to add{kind !== "contracts" && preview.updates.length + preview.unchanged > 0 ? <>, <span className="font-semibold">{preview.updates.length}</span> to update{preview.updates.length > 0 ? ` (${fieldCount(preview.updates)} ${fieldCount(preview.updates) === 1 ? "field" : "fields"} changed)` : ""}{update ? "" : " if you turn updating on"}, {preview.unchanged} unchanged</> : null}{otherSkipped ? <>, <span className="font-semibold">{otherSkipped}</span> skipped</> : null}{preview.warnings.length ? <>, {groupNotes(preview.warnings).length} {groupNotes(preview.warnings).length === 1 ? "note" : "notes"}</> : null}.
              {preview.columns.length > 0 && <span className="text-muted-foreground"> Columns used: {preview.columns.join(", ")}.</span>}</p>
            {(preview.skipped.length > 0 || preview.warnings.length > 0) && (
              <ul className="max-h-40 space-y-0.5 overflow-auto text-xs" data-testid="regimport-notes">
                {groupSkipped(preview.skipped).map((g, i) => <li key={`s${i}`} className="text-destructive">Skipped, {rowsLabel(g.rows)}: {g.message}</li>)}
                {groupNotes(preview.warnings).map((g, i) => <li key={`w${i}`} className="text-muted-foreground">{g.message} <span className="whitespace-nowrap">({rowsLabel(g.rows)})</span></li>)}
              </ul>
            )}
            {kind !== "contracts" && <UpdateOptIn testId="regimport-update" noun={k.label.toLowerCase()} updates={preview.updates} unchanged={preview.unchanged} on={update} onChange={setUpdate} />}
            <Button data-testid="regimport-apply" disabled={!preview.items.length && !(update && kind !== "contracts" && preview.updates.length)} onClick={apply}>Add {preview.items.length} {preview.items.length === 1 ? "row" : "rows"} to {k.label.toLowerCase()}{update && kind !== "contracts" && preview.updates.length > 0 ? ` and update ${preview.updates.length}` : ""}</Button>
          </div>
        )}
        {done && (
          <p data-testid="regimport-done">Added {done.n} {done.n === 1 ? "row" : "rows"}{done.updated ? `, updated ${done.updated}` : ""}. <Link to="/registers" search={{ tab: REGISTER_KINDS.find((x) => x.id === done.kind)!.tab }} className="font-medium text-primary underline-offset-2 hover:underline">Open the register →</Link></p>
        )}
      </CardContent>
    </Card>
  );
}

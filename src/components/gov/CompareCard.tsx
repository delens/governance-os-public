import { useRef, useState } from "react";
import { ClipboardCopy, FileDown, GitCompare } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { compareModels, diffCsv, diffDigest, type GroupDiff, type ModelDiff } from "@/domain/engine/compare";
import { parseModelFile } from "@/domain/engine/model-file";
import { download } from "@/lib/gov-utils";
import { useModel } from "@/store/model";

const SHOWN = 8;

function Group({ g }: { g: GroupDiff }) {
  const [all, setAll] = useState(false);
  const lines: { kind: "Added" | "Removed" | "Changed"; text: string }[] = [
    ...g.added.map((t) => ({ kind: "Added" as const, text: t })),
    ...g.removed.map((t) => ({ kind: "Removed" as const, text: t })),
    ...g.changed.map((c) => ({ kind: "Changed" as const, text: `${c.name}: ${c.what.join("; ")}` })),
  ];
  const shown = all ? lines : lines.slice(0, SHOWN);
  const tone = { Added: "text-success", Removed: "text-destructive", Changed: "text-warning-foreground" } as const;
  return (
    <section className="rounded-md border p-3" data-testid="compare-group">
      <h3 className="text-sm font-semibold">{g.label} <span className="font-normal text-muted-foreground">· {g.added.length} added, {g.removed.length} removed, {g.changed.length} changed</span></h3>
      <ul className="mt-2 space-y-1 text-xs">
        {shown.map((l, i) => <li key={i}><span className={`mr-1.5 font-medium ${tone[l.kind]}`}>{l.kind}</span>{l.text}</li>)}
      </ul>
      {lines.length > SHOWN && <Button type="button" size="sm" variant="ghost" className="mt-1 h-7 text-xs" onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : `Show all ${lines.length}`}</Button>}
    </section>
  );
}

/** Pick a saved model file and see what differs from the model in use. Nothing is opened or replaced. */
export function CompareCard() {
  const m = useModel();
  const file = useRef<HTMLInputElement>(null);
  const [diff, setDiff] = useState<ModelDiff | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const res = parseModelFile(await f.text());
      if (!res.ok) { setDiff(null); setError(res.error); return; }
      setName(f.name);
      setDiff(compareModels(res.model, m));
    } catch { setDiff(null); setError("The file could not be read."); }
    finally { if (file.current) file.current.value = ""; }
  };
  const health = (h: number | null) => (h === null ? "not scored" : `${h}`);
  return (
    <Card id="compare" className="scroll-mt-16" data-testid="compare-card">
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><GitCompare className="h-4 w-4" />What changed since a saved file</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">Choose a model file you saved earlier. You see what was added, removed or changed since then. Nothing is opened or replaced, and the file stays on this computer.</p>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" data-testid="compare-file" onChange={(e) => void onFile(e.target.files?.[0])} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => file.current?.click()}><GitCompare className="h-4 w-4" />Choose a saved file to compare</Button>
          {diff && <Button variant="ghost" size="sm" data-testid="compare-copy" onClick={() => { void (async () => {
            const text = diffDigest(diff, name || undefined);
            try { await navigator.clipboard.writeText(text); toast.success("Summary copied"); }
            catch { download("governance-os-what-changed-summary.txt", text, "text/plain;charset=utf-8"); toast.message("Could not copy, so the summary was downloaded"); }
          })(); }}><ClipboardCopy className="h-4 w-4" />Copy a short summary</Button>}
          {diff && diff.total > 0 && <Button variant="ghost" size="sm" onClick={() => download("governance-os-what-changed.csv", diffCsv(diff), "text/csv")}><FileDown className="h-4 w-4" />Download as CSV</Button>}
        </div>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        {diff && (
          <div className="space-y-3" data-testid="compare-result">
            <p className="text-sm">
              <span className="font-medium">{name}</span> (version {diff.before.version}) compared with now (version {diff.now.version}):{" "}
              <span className="font-medium">{diff.total === 0 ? "no differences in the records compared" : `${diff.total} difference${diff.total === 1 ? "" : "s"}`}</span>.
            </p>
            <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded border p-2"><dt className="text-muted-foreground">Model health</dt><dd className="font-mono text-sm">{health(diff.before.health)} → {health(diff.now.health)}</dd></div>
              <div className="rounded border p-2"><dt className="text-muted-foreground">Maturity</dt><dd className="font-mono text-sm">{diff.before.maturity} → {diff.now.maturity}</dd></div>
              <div className="rounded border p-2"><dt className="text-muted-foreground">Open findings</dt><dd className="font-mono text-sm">{diff.before.findings} → {diff.now.findings}</dd></div>
            </dl>
            <div className="grid gap-2 lg:grid-cols-2">{diff.groups.map((g) => <Group key={g.label} g={g} />)}</div>
            <p className="text-[11px] text-muted-foreground">Compared: glossary terms, critical data elements, roles and people, processes, systems, issues, quality rules, AI rules, master data, reports and documents. Records are matched by id, so a rename shows as one change.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

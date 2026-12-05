import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { FileDown, FileJson, Upload } from "lucide-react";
import { PageHeader } from "@/components/gov/ui";
import { download, downloadRegistersWorkbook } from "@/lib/gov-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGov, useModel } from "@/store/model";
import { parseModelFile } from "@/domain/engine/model-file";
import { fileSlug } from "@/domain/engine/helpers";
import type { ModelState } from "@/domain/types";
import { toast } from "sonner";
import { recordBackup } from "@/lib/backup";
import { CompareCard } from "@/components/gov/CompareCard";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/export")({
  head: () => ({ meta: [
    { title: "Export model · Governance OS" },
    { name: "description", content: "Export or import the governance model as JSON and map it to Collibra, OpenMetadata and Microsoft Purview." },
    { property: "og:title", content: "Export model · Governance OS" },
    { property: "og:description", content: "Export or import the governance model as JSON and map it to Collibra, OpenMetadata and Microsoft Purview." },
  ] }),
  component: ExportPage,
});

type Platform = "collibra" | "openmetadata" | "purview";
const PLATFORMS: { id: Platform; label: string }[] = [
  { id: "collibra", label: "Collibra" }, { id: "openmetadata", label: "OpenMetadata" }, { id: "purview", label: "Microsoft Purview / Fabric" },
];
type Row = { entity: string; count: (m: ModelState) => number; collibra: string; openmetadata: string; purview: string };
const MAPPING: Row[] = [
  { entity: "Governance bodies", count: (m) => m.bodies.length, collibra: "Communities / sub-communities", openmetadata: "Teams (Business Unit, Division, Group)", purview: "Governance domains" },
  { entity: "Roles & holders", count: (m) => m.roles.length, collibra: "Resource roles + responsibilities (Owner, Steward)", openmetadata: "Roles, users, asset owners & experts", purview: "Domain roles (Domain owner, Data steward)" },
  { entity: "Critical data elements", count: (m) => m.cdes.length, collibra: "Data Element / Business Term with CDE flag", openmetadata: "Glossary terms tagged as CDE", purview: "Critical data elements (Unified Catalog)" },
  { entity: "Governance processes & RACI", count: (m) => m.processes.length, collibra: "Process assets + responsibilities", openmetadata: "Ownership + custom properties", purview: "Domain roles + documented policies" },
  { entity: "Decision rights", count: (m) => m.decisionRights.length, collibra: "Policy / Standard assets with approvers", openmetadata: "Glossary/term reviewers + custom properties", purview: "Policies + approval workflows" },
  { entity: "Workflows (steps, SLAs, escalation)", count: (m) => m.workflows.length, collibra: "Workflow definitions (BPMN)", openmetadata: "Governance workflows / tasks", purview: "Unified Catalog workflows / Power Automate" },
  { entity: "Controls", count: (m) => m.controls.length, collibra: "Control / Data Quality Rule assets", openmetadata: "Test suites / data contracts", purview: "Data quality rules + health controls" },
  { entity: "KPIs", count: (m) => m.kpis.length, collibra: "Insights / dashboard metrics", openmetadata: "Data Insights KPIs", purview: "OKRs + health management reports" },
  { entity: "Data quality issues", count: (m) => m.dqIssues.length, collibra: "Data Issue assets + issue workflow", openmetadata: "Incident Manager (test case incidents)", purview: "Data quality / health actions" },
  { entity: "DQ business rules (owner, target / acceptable / minimum per CDE)", count: (m) => m.dqRules.filter((r) => r.kind !== "technical").length, collibra: "Business Rule assets linked to data elements, with threshold attributes", openmetadata: "Glossary term custom properties (no native business-rule type); thresholds on the linked test cases", purview: "Data quality rules on critical data elements with thresholds" },
  { entity: "DQ technical rules (system, field, expression, technical owner)", count: (m) => m.dqRules.filter((r) => r.kind === "technical").length, collibra: "Data Quality Rule / metric assets that implement the business rule", openmetadata: "Test definitions and test cases on table columns", purview: "Data quality rules on data assets (Purview Data Quality)" },
  { entity: "Master data entities (system of record, match and survivorship)", count: (m) => (m.masterEntities ?? []).length, collibra: "Custom asset type linked to systems and data elements", openmetadata: "Glossary terms or domains with custom properties", purview: "Business concepts / data products with custom attributes" },
  { entity: "Reference code lists", count: (m) => (m.codeLists ?? []).length, collibra: "Code Set / Code Value assets (Reference Data)", openmetadata: "Classifications and tags, or glossary terms", purview: "Custom attributes or glossary terms (no native code-list type)" },
  { entity: "Processing records (GDPR Art. 30)", count: (m) => (m.processingActivities ?? []).length, collibra: "Privacy module or custom asset type", openmetadata: "Custom properties on domains and tables", purview: "Not native in the catalog — keep in Governance OS or a privacy tool" },
  { entity: "Retention schedule", count: (m) => (m.retentionRules ?? []).length, collibra: "Custom asset type or policy assets with retention attributes", openmetadata: "Custom properties (retention period) on tables and domains", purview: "Data lifecycle / retention labels (Microsoft Purview Data Lifecycle Management)" },
  { entity: "Certified reports", count: (m) => (m.reports ?? []).length, collibra: "Report assets with a certification attribute", openmetadata: "Dashboard assets with a certification tag", purview: "Report assets with endorsement (Promoted / Certified in Power BI)" },
  { entity: "Data contracts on flows", count: (m) => (m.flows ?? []).filter((f) => f.contract && f.contract.status !== "none").length, collibra: "Data contract or interface assets linked to lineage", openmetadata: "Data contracts on tables", purview: "Not native — keep in Governance OS or the integration repository" },
  { entity: "AI data rules", count: (m) => (m.aiRules ?? []).length, collibra: "AI use-case / policy assets linked to data assets", openmetadata: "Domain and asset tags plus custom AI-use properties", purview: "Sensitivity and AI governance policies" },
  { entity: "Maturity assessment", count: (m) => m.questions.length, collibra: "Assessments module (custom template)", openmetadata: "Custom properties (no native module)", purview: "Not native — keep in Governance OS" },
];

const MAPPING_PREVIEW = 8;

function ExportPage() {
  const m = useModel();
  const importModel = useGov((s) => s.importModel);
  const file = useRef<HTMLInputElement>(null);
  const [platform, setPlatform] = useState<Platform>("collibra");
  const [allRows, setAllRows] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const json = JSON.stringify(m, null, 2);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const res = parseModelFile(await f.text());
      if (!res.ok) throw new Error(res.error);
      importModel(res.model);
      toast.success("Model opened", { description: res.summary });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read the file.");
    } finally {
      if (file.current) file.current.value = "";
    }
  };
  const csv = () => [["Entity", "Count", "Collibra", "OpenMetadata", "Microsoft Purview / Fabric"], ...MAPPING.map((r) => [r.entity, String(r.count(m)), r.collibra, r.openmetadata, r.purview])]
    .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");

  return (
    <div className="space-y-4">
      <PageHeader title="Export model" desc="The whole operating model is portable, storage-agnostic JSON. Download it, re-import it, or use the mapping to load it into your governance platform." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle>Download</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="text-sm text-muted-foreground">Schema <span className="font-mono">{m.schemaVersion}</span> · model v{m.version} · {(json.length / 1024).toFixed(1)} KB</div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <Badge variant="outline">{m.bodies.length} bodies</Badge><Badge variant="outline">{m.roles.length} roles</Badge><Badge variant="outline">{m.processes.length} processes</Badge>
              <Badge variant="outline">{m.workflows.length} workflows</Badge><Badge variant="outline">{m.cdes.length} CDEs</Badge><Badge variant="outline">{(m.aiRules ?? []).length} AI rules</Badge><Badge variant="outline">{m.dqIssues.length} DQ issues</Badge><Badge variant="outline">{m.runs.length} stress-test run{m.runs.length === 1 ? "" : "s"}</Badge>
            </div>
            <Button className="w-full" onClick={() => { download(`${fileSlug(m)}-governance-model-v${m.version}.json`, json); recordBackup(m); window.dispatchEvent(new Event("govos-backup")); }}><FileJson className="h-4 w-4" />Download JSON</Button>
            <Button variant="outline" className="w-full" data-testid="export-all-xlsx" onClick={() => void downloadRegistersWorkbook(m)}><FileDown className="h-4 w-4" />All lists and registers (Excel, one sheet each)</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle>Import</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">Keep a copy or move it to another computer, no account needed. Opening a file (or a blueprint JSON from the Blueprint page) replaces the current model.</p>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            <Button variant="outline" className="w-full" onClick={() => file.current?.click()}><Upload className="h-4 w-4" />Choose JSON file</Button>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </CardContent>
        </Card>
        <Card className="hidden sm:block" data-testid="export-preview">
          <CardHeader className="pb-2"><CardTitle>Preview</CardTitle></CardHeader>
          <CardContent><pre className="h-40 overflow-auto rounded bg-muted p-2 font-mono text-xs leading-snug">{json.slice(0, 3000)}{json.length > 3000 && "\n…"}</pre></CardContent>
        </Card>
      </div>
      <CompareCard />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div><CardTitle>Platform mapping</CardTitle><p className="text-xs text-muted-foreground">Pick your catalogue; the CSV holds all three.</p></div>
          <Button size="sm" variant="outline" onClick={() => download("governance-os-platform-mapping.csv", csv(), "text/csv")}><FileDown className="h-4 w-4" />CSV</Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <div role="radiogroup" aria-label="Target platform" className="mb-3 flex flex-wrap gap-1.5">
            {PLATFORMS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={platform === p.id} data-testid={`mapping-${p.id}`} onClick={() => setPlatform(p.id)}
                className={cn("rounded-md border px-3 py-1.5 text-sm", platform === p.id ? "border-primary bg-primary/10 font-semibold text-primary" : "hover:bg-muted")}>{p.label}</button>
            ))}
          </div>
          <Table aria-label={`Mapping to ${PLATFORMS.find((p) => p.id === platform)!.label}`}>
            <TableHeader><TableRow><TableHead>Governance OS entity</TableHead><TableHead className="text-right">Count</TableHead><TableHead>{PLATFORMS.find((p) => p.id === platform)!.label}</TableHead></TableRow></TableHeader>
            <TableBody>
              {(allRows ? MAPPING : MAPPING.slice(0, MAPPING_PREVIEW)).map((r) => (
                <TableRow key={r.entity}>
                  <TableCell className="font-medium">{r.entity}</TableCell>
                  <TableCell className="text-right font-mono">{r.count(m)}</TableCell>
                  <TableCell className="text-xs">{r[platform]}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {MAPPING.length > MAPPING_PREVIEW && (
            <Button size="sm" variant="ghost" className="mt-1" data-testid="mapping-all" aria-expanded={allRows} onClick={() => setAllRows((v) => !v)}>
              {allRows ? "Show fewer" : `Show all ${MAPPING.length} entities`}
            </Button>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Indicative mapping for planning an import; object names vary by platform version and configuration.</p>
        </CardContent>
      </Card>
    </div>
  );
}

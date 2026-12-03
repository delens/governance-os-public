import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { FileDown, FileJson, Upload } from "lucide-react";
import { PageHeader } from "@/components/gov/ui";
import { download } from "@/lib/gov-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGov, useModel } from "@/store/model";
import { SCHEMA_VERSION } from "@/domain/seed";
import { fileSlug } from "@/domain/engine/helpers";
import type { ModelState } from "@/domain/types";
import { toast } from "sonner";

export const Route = createFileRoute("/export")({
  head: () => ({ meta: [
    { title: "Export model · Governance OS" },
    { name: "description", content: "Export or import the governance model as JSON and map it to Collibra, OpenMetadata and Microsoft Purview." },
    { property: "og:title", content: "Export model · Governance OS" },
    { property: "og:description", content: "Export or import the governance model as JSON and map it to Collibra, OpenMetadata and Microsoft Purview." },
  ] }),
  component: ExportPage,
});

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
  { entity: "DQ rules (with CDE tolerances)", count: (m) => m.dqRules.length, collibra: "Data quality rules / metrics linked to assets", openmetadata: "Test definitions and test cases", purview: "Data quality rules (Purview Data Quality)" },
  { entity: "AI data rules", count: (m) => (m.aiRules ?? []).length, collibra: "AI use-case / policy assets linked to data assets", openmetadata: "Domain and asset tags plus custom AI-use properties", purview: "Sensitivity and AI governance policies" },
  { entity: "Maturity assessment", count: (m) => m.questions.length, collibra: "Assessments module (custom template)", openmetadata: "Custom properties (no native module)", purview: "Not native — keep in Governance OS" },
];

function isModel(x: unknown): x is ModelState {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  const arrays = ["bodies", "roles", "processes", "decisionRights", "workflows", "controls", "kpis", "cdes", "questions", "runs", "dqIssues"];
  const objects = ["raci", "answers", "targets"];
  return typeof o["schemaVersion"] === "string" && (o["schemaVersion"] as string).startsWith("govos/") && typeof o["version"] === "number"
    && arrays.every((k) => Array.isArray(o[k])) && objects.every((k) => o[k] !== null && typeof o[k] === "object");
}

function ExportPage() {
  const m = useModel();
  const importModel = useGov((s) => s.importModel);
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const json = JSON.stringify(m, null, 2);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const parsed: unknown = JSON.parse(await f.text());
      const candidate = parsed && typeof parsed === "object" && "model" in parsed ? (parsed as { model: unknown }).model : parsed;
      if (!isModel(candidate)) throw new Error(`Not a Governance OS model (expected schemaVersion "${SCHEMA_VERSION}" and all model collections).`);
      importModel(candidate);
      toast.success("Model imported", { description: `${candidate.roles.length} roles, ${candidate.cdes.length} CDEs, model v${candidate.version}` });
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
          <CardHeader className="pb-2"><CardTitle className="text-sm">Download</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="text-sm text-muted-foreground">Schema <span className="font-mono">{m.schemaVersion}</span> · model v{m.version} · {(json.length / 1024).toFixed(1)} KB</div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <Badge variant="outline">{m.bodies.length} bodies</Badge><Badge variant="outline">{m.roles.length} roles</Badge><Badge variant="outline">{m.processes.length} processes</Badge>
              <Badge variant="outline">{m.workflows.length} workflows</Badge><Badge variant="outline">{m.cdes.length} CDEs</Badge><Badge variant="outline">{(m.aiRules ?? []).length} AI rules</Badge><Badge variant="outline">{m.dqIssues.length} DQ issues</Badge><Badge variant="outline">{m.runs.length} runs</Badge>
            </div>
            <Button className="w-full" onClick={() => download(`${fileSlug(m)}-governance-model-v${m.version}.json`, json)}><FileJson className="h-4 w-4" />Download JSON</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Import</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">Load a previously exported model (or a blueprint JSON from Implement). This replaces the current model in this browser.</p>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            <Button variant="outline" className="w-full" onClick={() => file.current?.click()}><Upload className="h-4 w-4" />Choose JSON file</Button>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Preview</CardTitle></CardHeader>
          <CardContent><pre className="h-40 overflow-auto rounded bg-muted p-2 font-mono text-[10px] leading-tight">{json.slice(0, 3000)}{json.length > 3000 && "\n…"}</pre></CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm">Platform mapping</CardTitle>
          <Button size="sm" variant="outline" onClick={() => download("governance-os-platform-mapping.csv", csv(), "text/csv")}><FileDown className="h-4 w-4" />CSV</Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Governance OS entity</TableHead><TableHead className="text-right">Count</TableHead><TableHead>Collibra</TableHead><TableHead>OpenMetadata</TableHead><TableHead>Microsoft Purview / Fabric</TableHead></TableRow></TableHeader>
            <TableBody>
              {MAPPING.map((r) => (
                <TableRow key={r.entity}>
                  <TableCell className="font-medium">{r.entity}</TableCell>
                  <TableCell className="text-right font-mono">{r.count(m)}</TableCell>
                  <TableCell className="text-xs">{r.collibra}</TableCell>
                  <TableCell className="text-xs">{r.openmetadata}</TableCell>
                  <TableCell className="text-xs">{r.purview}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-2 text-[11px] text-muted-foreground">Indicative mapping for planning an import; object names vary by platform version and configuration.</p>
        </CardContent>
      </Card>
    </div>
  );
}

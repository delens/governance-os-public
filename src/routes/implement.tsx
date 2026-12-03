import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { FileDown, FileJson, Printer } from "lucide-react";
import { PageHeader } from "@/components/gov/ui";
import { download } from "@/lib/gov-utils";
import { Markdown } from "@/components/gov/Markdown";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { companyLabel, fileSlug, officeLabel } from "@/domain/engine/helpers";
import { useModel } from "@/store/model";
import { blueprintMarkdown, buildBlueprint } from "@/domain/engine/blueprint";
import { overallMaturity } from "@/domain/engine/maturity";
import { findWeaknesses, healthScore } from "@/domain/engine/validation";

export const Route = createFileRoute("/implement")({
  head: () => ({ meta: [
    { title: "Blueprint · Governance OS" },
    { name: "description", content: "Generate the Halvard Group governance operating model blueprint and roadmap." },
    { property: "og:title", content: "Blueprint · Governance OS" },
    { property: "og:description", content: "Generate the Halvard Group governance operating model blueprint and roadmap." },
  ] }),
  component: Implement,
});

function Implement() {
  const m = useModel();
  const bp = useMemo(() => buildBlueprint(m), [m]);
  const maturity = useMemo(() => overallMaturity(m), [m]);
  const health = useMemo(() => healthScore(findWeaknesses(m)), [m]);
  const stamp = `${fileSlug(m)}-governance-blueprint-v${m.version}`;
  return (
    <div className="space-y-4">
      <div className="print:hidden"><PageHeader title="Blueprint" desc="A ready-to-circulate blueprint generated from the live model: structure, RACI, decision rights, procedures, controls, KPIs, DQ rule inventory, AI data governance, artefact register, a 30/60/90-day roadmap, mission coverage, glossary and lineage status, a twelve-month roadmap, adoption and ethics, the policy library and open risks."
        actions={<>
          <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" />Print / PDF</Button>
          <Button variant="outline" onClick={() => download(`${stamp}.md`, blueprintMarkdown(bp), "text/markdown")}><FileDown className="h-4 w-4" />Markdown</Button>
          <Button onClick={() => download(`${stamp}.json`, JSON.stringify({ blueprint: bp, model: m }, null, 2))}><FileJson className="h-4 w-4" />JSON</Button>
        </>} /></div>
      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)] print:block">
        <nav className="space-y-0.5 self-start text-sm lg:sticky lg:top-16 print:hidden">
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Contents</div>
          {bp.sections.map((s) => <a key={s.id} href={`#bp-${s.id}`} className="block rounded px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground">{s.title}</a>)}
        </nav>
        <Card className="print:border-0 print:shadow-none">
          <CardContent className="mx-auto max-w-4xl p-6 md:p-10 print:max-w-none print:p-0">
            <div className="hidden print:flex print:min-h-[230mm] print:flex-col print:justify-center print:break-after-page">
              <div className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{companyLabel(m)} · Confidential</div>
              <h2 className="mt-3 text-4xl font-semibold tracking-tight">{bp.title}</h2>
              <div className="mt-2 text-lg text-muted-foreground">{bp.subtitle}</div>
              <div className="mt-10 text-sm">Prepared by {officeLabel(m)}</div>
              <dl className="mt-6 grid max-w-md grid-cols-2 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Generated</dt><dd>{new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</dd>
                <dt className="text-muted-foreground">Model version</dt><dd className="font-mono">v{m.version}</dd>
                <dt className="text-muted-foreground">Overall maturity</dt><dd className="font-mono">{maturity} / 5</dd>
                <dt className="text-muted-foreground">Model health</dt><dd className="font-mono">{health} / 100</dd>
              </dl>
            </div>
            <div className="mb-6 border-b pb-4 print:hidden">
              <div className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{companyLabel(m)} · Confidential</div>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">{bp.title}</h2>
              <div className="text-sm text-muted-foreground">{bp.subtitle}</div>
            </div>
            {bp.sections.map((s, i) => (
              <section key={s.id} id={`bp-${s.id}`} className={`mb-8 scroll-mt-16 ${i > 0 ? "print:break-before-page" : ""}`}>
                <h2 className="mb-2 border-b pb-1 text-lg font-semibold print:break-after-avoid">{s.title}</h2>
                <Markdown md={s.md} />
              </section>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

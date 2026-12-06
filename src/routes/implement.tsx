import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ChevronDown, FileDown, FileJson, Printer } from "lucide-react";
import { PageHeader } from "@/components/gov/ui";
import { download } from "@/lib/gov-utils";
import { Markdown } from "@/components/gov/Markdown";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { companyLabel, fileSlug, officeLabel } from "@/domain/engine/helpers";
import { useModel } from "@/store/model";
import { blueprintMarkdown, buildBlueprint } from "@/domain/engine/blueprint";
import { answeredMissionIds, overallMaturity } from "@/domain/engine/maturity";
import { findWeaknesses, healthScore } from "@/domain/engine/validation";
import { healthReadiness } from "@/domain/engine/health-readiness";

export const Route = createFileRoute("/implement")({
  head: () => ({ meta: [
    { title: "Blueprint · Governance OS" },
    { name: "description", content: "Generate the governance operating model blueprint and roadmap." },
    { property: "og:title", content: "Blueprint · Governance OS" },
    { property: "og:description", content: "Generate the governance operating model blueprint and roadmap." },
  ] }),
  component: Implement,
});

function Implement() {
  const m = useModel();
  const bp = useMemo(() => buildBlueprint(m), [m]);
  const maturity = useMemo(() => overallMaturity(m), [m]);
  const health = useMemo(() => healthScore(findWeaknesses(m)), [m]);
  const stamp = `${fileSlug(m)}-governance-blueprint-v${m.version}`;
  const [open, setOpen] = useState<Set<string>>(() => new Set(bp.sections.slice(0, 1).map((s) => s.id)));
  const allOpen = bp.sections.every((s) => open.has(s.id));
  const toggle = (id: string, force?: boolean) => setOpen((prev) => {
    const next = new Set(prev);
    if (force ?? !next.has(id)) next.add(id); else next.delete(id);
    return next;
  });
  return (
    <div className="space-y-4">
      <div className="print:hidden"><PageHeader title="Blueprint" desc="The full operating model document, written from the model as it is now. Open a section to read it; printing always includes every section."
        actions={<>
          <Button onClick={() => window.print()}><Printer className="h-4 w-4" />Print / PDF</Button>
          <Button variant="outline" onClick={() => download(`${stamp}.md`, blueprintMarkdown(bp), "text/markdown")}><FileDown className="h-4 w-4" />Markdown</Button>
          <Button variant="outline" onClick={() => download(`${stamp}.json`, JSON.stringify({ blueprint: bp, model: m }, null, 2))}><FileJson className="h-4 w-4" />JSON</Button>
        </>} /></div>
      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)] print:block">
        <nav className="space-y-0.5 self-start text-sm lg:sticky lg:top-16 print:hidden">
          <div className="mb-1 hidden text-xs font-medium uppercase tracking-wide text-muted-foreground lg:block">Contents</div>
          {/* Below lg a compact jump list stands in for the full contents, so 20 sections are one tap away without a long list on top. */}
          <label className="block lg:hidden">
            <span className="sr-only">Jump to a section</span>
            <select data-testid="bp-jump" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value="" onChange={(e) => { const id = e.target.value; if (!id) return; toggle(id, true); requestAnimationFrame(() => document.getElementById(`bp-${id}`)?.scrollIntoView({ block: "start" })); }}>
              <option value="">Jump to a section…</option>
              {bp.sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </label>
          <div className="hidden lg:block" data-testid="bp-contents">{bp.sections.map((s) => <a key={s.id} href={`#bp-${s.id}`} onClick={() => toggle(s.id, true)} className="block rounded px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground">{s.title}</a>)}</div>
          <Button type="button" variant="link" size="sm" className="h-auto px-2 pt-2" onClick={() => setOpen(allOpen ? new Set() : new Set(bp.sections.map((s) => s.id)))}>
            {allOpen ? "Collapse all sections" : "Open all sections"}
          </Button>
        </nav>
        <Card className="print:border-0 print:shadow-none">
          <CardContent className="mx-auto max-w-4xl p-4 sm:p-6 md:p-10 print:max-w-none print:p-0">
            <div className="hidden print:flex print:min-h-[230mm] print:flex-col print:justify-center print:break-after-page">
              <div className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{companyLabel(m)} · Confidential</div>
              <h2 className="mt-3 text-4xl font-semibold tracking-tight">{bp.title}</h2>
              <div className="mt-2 text-lg text-muted-foreground">{bp.subtitle}</div>
              <div className="mt-10 text-sm">Prepared by {officeLabel(m)}</div>
              <dl className="mt-6 grid max-w-md grid-cols-2 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Generated</dt><dd>{new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</dd>
                <dt className="text-muted-foreground">Model version</dt><dd className="font-mono">v{m.version}</dd>
                <dt className="text-muted-foreground">Overall maturity</dt><dd className="font-mono">{answeredMissionIds(m).length ? `${maturity} / 5` : "not assessed yet"}</dd>
                <dt className="text-muted-foreground">Model health</dt><dd className="font-mono">{healthReadiness(m).scored ? `${health} / 100` : "not scored yet"}</dd>
              </dl>
            </div>
            <div className="mb-6 border-b pb-4 print:hidden">
              <div className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{companyLabel(m)} · Confidential</div>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">{bp.title}</h2>
              <div className="text-sm text-muted-foreground">{bp.subtitle}</div>
            </div>
            {bp.sections.map((s, i) => (
              <section key={s.id} id={`bp-${s.id}`} data-testid="bp-section" className={`mb-4 scroll-mt-16 print:mb-8 ${i > 0 ? "print:break-before-page" : ""}`}>
                <h3 className="border-b pb-1 text-lg font-semibold print:break-after-avoid">
                  <button type="button" className="flex w-full items-center justify-between gap-2 text-left print:pointer-events-none" aria-expanded={open.has(s.id)} aria-controls={`bp-body-${s.id}`} onClick={() => toggle(s.id)}>
                    <span>{s.title}</span>
                    <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform print:hidden ${open.has(s.id) ? "rotate-180" : ""}`} />
                  </button>
                </h3>
                <div id={`bp-body-${s.id}`} className={open.has(s.id) ? "mt-2" : "hidden print:mt-2 print:block"}>
                  <Markdown md={s.md} />
                </div>
              </section>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

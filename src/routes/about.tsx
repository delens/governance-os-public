import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicShell } from "@/components/gov/PublicShell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { FRAMEWORKS } from "@/domain/frameworks";

const TITLE = "About Governance OS";
const DESC = "Design, test and run your data governance operating model: owners, responsibilities, catalogue, data quality and rules for AI use. Free to use now, no account needed.";

export const Route = createFileRoute("/about")({
  head: () => ({ meta: [
    { title: `${TITLE} · Governance OS` },
    { name: "description", content: DESC },
    { property: "og:title", content: TITLE },
    { property: "og:description", content: DESC },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: About,
});

const DOES: { title: string; body: string }[] = [
  { title: "Who decides", body: "Governance bodies, roles and named people, decision rights and a who-does-what view per process. Vacant and overloaded owners are flagged." },
  { title: "Know and trust the data", body: "Critical data elements, glossary, systems and lineage, quality rules with tolerances, and issues tracked from logging to closure." },
  { title: "Use data and AI responsibly", body: "Which data each AI tool may use, the EU AI Act risk band and role, logging and review dates, plus ethics reviews and bias screens." },
  { title: "Prove it is done", body: "Every practice and output has a definition, steps and a “done when” list. Done needs linked evidence and a second person’s approval." },
  { title: "Test and plan", body: "Stress-test the model against people leaving or rules changing, then get a 90-day plan, a twelve-month roadmap and a policy library." },
  { title: "Report upwards", body: "A one-click steering committee report and a printable blueprint. Save the model to a file or keep it in a cloud workspace." },
];

const REFS = ["ai-act", "gdpr", "nis2", "iso-25012", "iso-8000", "iso-38505", "iso-42001"];

function About() {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const refs = REFS.map((id) => FRAMEWORKS[id] ?? Object.values(FRAMEWORKS).find((f) => f.id.startsWith(id))).filter((f): f is NonNullable<typeof f> => Boolean(f));
  return (
    <PublicShell>
      <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Your data governance operating model, designed and run in one place</h1>
        <p className="mt-3 max-w-2xl text-base text-muted-foreground">Governance OS helps a data leader decide who owns what, check that it works, and show the board where things stand. Open the pre-filled demo of a made-up manufacturer, or start with your own company.</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button asChild size="lg"><Link to="/overview">Open the demo</Link></Button>
          <Link to="/try" className="text-sm font-medium underline-offset-2 hover:underline">or assess your own company</Link>
        </div>

        <section className="mt-12" aria-labelledby="does">
          <h2 id="does" className="text-lg font-semibold">What it does</h2>
          <ul className="mt-3 divide-y sm:mt-4 sm:grid sm:grid-cols-2 sm:gap-4 sm:divide-y-0 lg:grid-cols-3" data-testid="about-does">
            {DOES.map((d) => (
              <li key={d.title} className="py-3 sm:rounded-lg sm:border sm:bg-card sm:p-4">
                <div className="text-sm font-semibold">{d.title}</div>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{d.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12 grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-lg font-semibold">Who it is for</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
              <li>Chief Data Officers and heads of data governance in mid-size companies.</li>
              <li>Data governance leads setting up or resetting a programme, who need something more concrete than slides and spreadsheets.</li>
              <li>Data owners and stewards who want to see what is expected of them and how “done” is checked.</li>
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">It works for any industry. The demo company, Halvard Group, makes and distributes industrial products.</p>
          </div>
          <div>
            <h2 className="text-lg font-semibold">What is free now</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
              <li>Everything in the app, with or without an account.</li>
              <li>Without an account your model stays in your browser. Save it to a file to keep a copy or move it to another computer.</li>
              <li>With an account you can keep workspaces in the cloud (EU region).</li>
            </ul>
            <p className="mt-3 text-sm text-muted-foreground"><span className="font-medium text-foreground">Pro is coming later</span> for larger teams. Prices are not set yet.</p>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="refs">
          <h2 id="refs" className="text-lg font-semibold">Regulations and standards it refers to</h2>
          <p className="mt-1 text-sm text-muted-foreground">Pages explain how each one applies, in plain words. This is guidance, not legal advice; the official texts prevail.</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {refs.map((f) => (
              <li key={f.id} className="rounded-lg border p-3" data-testid={`about-ref-${f.id}`}>
                <a href={f.href} target="_blank" rel="noreferrer" className="text-sm font-semibold underline-offset-2 hover:underline">{f.name}</a>
                <p className={cn("mt-1 text-xs leading-relaxed text-muted-foreground sm:line-clamp-none", !open.has(f.id) && "line-clamp-2")}>{f.blurb}</p>
                <button type="button" className="mt-1 min-h-6 text-xs font-medium text-primary underline-offset-2 hover:underline sm:hidden" aria-expanded={open.has(f.id)} onClick={() => toggle(f.id)}>{open.has(f.id) ? "Show less" : "Read more"}</button>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12" aria-labelledby="who" data-testid="about-who">
          <h2 id="who" className="text-lg font-semibold">Who is behind it</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Governance OS is built and maintained by <span className="font-medium text-foreground">Patrick Lens</span>.</p>
        </section>

        <section className="mt-12 rounded-lg border bg-muted/40 p-4 text-sm leading-relaxed">
          <h2 className="font-semibold">How it works under the hood</h2>
          <p className="mt-1 text-muted-foreground">Scores, checks, plans and reports come from fixed rules you can read, not from an AI model. It stores as little as possible: an account needs only a sign-in, and your model holds only what you type into it.</p>
        </section>
      </article>
    </PublicShell>
  );
}

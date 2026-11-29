import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PublicShell } from "@/components/gov/PublicShell";
import { MISSIONS } from "@/domain/missions";
import { PHASES, VALUE_LINE } from "@/domain/guide";
import { PLAN_FEATURES } from "@/lib/cloud/plans";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Governance OS" },
    { name: "description", content: "Know who owns your data and what to fix first. Diagnose, design, plan." },
    { property: "og:title", content: "Governance OS" },
    { property: "og:description", content: "Know who owns your data and what to fix first. Diagnose, design, plan." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Landing,
});

function Landing() {
  return (
    <PublicShell>
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 md:py-16">
        <p className="mb-4 max-w-xl text-xs font-medium leading-relaxed text-primary">For data and governance leads · no specialist knowledge needed</p>
        <h1 className="max-w-3xl text-3xl font-semibold leading-tight text-foreground sm:text-4xl md:text-5xl">
          Know who owns your data, and what to fix first.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
          {VALUE_LINE} Scores come from fixed rules, not AI, and you do not need an account to start.
        </p>
        <div className="mt-7 grid gap-3 sm:flex sm:flex-wrap">
          <Button asChild size="lg" className="h-11 px-4"><Link to="/try">Start the free diagnostic <ArrowRight className="h-4 w-4" /></Link></Button>
          <Button asChild size="lg" variant="outline" className="h-auto min-h-11 whitespace-normal px-4 text-center"><Link to="/overview">Look around with a demo company</Link></Button>
        </div>
        <p className="mt-4 max-w-2xl text-xs leading-relaxed text-muted-foreground">The free diagnostic takes about ten minutes and ends with a short report. The demo company, Halvard Group, is made up.</p>
      </section>

      <section className="border-y bg-muted/30">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
          <h2 className="text-xl font-semibold sm:text-2xl">How it works: three steps</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3 md:gap-4">
            {PHASES.map((p) => (
              <Card key={p.id} className="flex flex-col shadow-none transition-colors hover:border-primary/40">
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 font-mono text-sm font-semibold text-primary">{p.n}</span>
                    <CardTitle className="text-lg">{p.title}</CardTitle>
                  </div>
                  <CardDescription className="pt-2 text-sm">{p.blurb}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto pt-3 text-sm">
                  <span className="font-medium">You get: </span><span className="text-muted-foreground">{p.produces}.</span>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
        <h2 className="text-xl font-semibold sm:text-2xl">Six outcomes it helps you reach</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Everything in the app is organised around these, in plain terms rather than technical topics.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MISSIONS.map((m) => (
            <Card key={m.id} className="shadow-none transition-colors hover:border-primary/40">
              <CardHeader>
                <CardTitle className="text-base">{m.name}</CardTitle>
                <CardDescription>{m.promise}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-t bg-muted/30">
      <div className="mx-auto grid max-w-5xl gap-4 px-4 py-10 sm:px-6 sm:py-12 md:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Free</p>
            <CardTitle className="text-xl">Diagnostic and overview</CardTitle>
            <CardDescription>Use it without signing up. Create an account when you want to keep the result.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            <ul className="mb-6 flex-1 space-y-3 text-sm leading-relaxed">
              {PLAN_FEATURES.free.map((item) => (
                <li key={item} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />{item}</li>
              ))}
            </ul>
            <Button asChild className="h-11 w-full sm:w-fit"><Link to="/try">Run the diagnostic</Link></Button>
          </CardContent>
        </Card>
        <Card className="flex flex-col border-primary/35">
          <CardHeader>
            <p className="mb-2 text-xs font-semibold text-primary">Pro</p>
            <CardTitle className="text-xl">Design, test and publish</CardTitle>
            <CardDescription>Price to be confirmed. Upgrade checkout is not connected yet — you can join the waitlist from the product.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            <ul className="mb-6 flex-1 space-y-3 text-sm leading-relaxed">
              {PLAN_FEATURES.pro.map((item) => (
                <li key={item} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />{item}</li>
              ))}
            </ul>
            <Button asChild variant="outline" className="h-11 w-full sm:w-fit"><Link to="/signin">Sign in to manage a plan</Link></Button>
          </CardContent>
        </Card>
      </div>
      </section>
    </PublicShell>
  );
}

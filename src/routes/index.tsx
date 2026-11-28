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
  ] }),
  component: Landing,
});

function Landing() {
  return (
    <PublicShell>
      <section className="mx-auto max-w-5xl px-4 pb-14 pt-12 md:pt-16">
        <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">For data and governance leads · no specialist knowledge needed</p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
          Know who owns your data, and what to fix first.
        </h1>
        <p className="mt-4 max-w-2xl text-base text-muted-foreground md:text-lg">
          {VALUE_LINE} Scores come from fixed rules, not AI, and you do not need an account to start.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg"><Link to="/try">Start the free diagnostic <ArrowRight className="h-4 w-4" /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/overview">Look around with a demo company</Link></Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">The free diagnostic takes about ten minutes and ends with a short report. The demo company, Halvard Group, is made up.</p>
      </section>

      <section className="border-y bg-muted/30">
        <div className="mx-auto max-w-5xl px-4 py-12">
          <h2 className="text-2xl font-semibold tracking-tight">How it works: three steps</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {PHASES.map((p) => (
              <Card key={p.id} className="shadow-none">
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary font-mono text-sm font-semibold text-primary-foreground">{p.n}</span>
                    <CardTitle className="text-lg">{p.title}</CardTitle>
                  </div>
                  <CardDescription className="pt-1 text-sm">{p.blurb}</CardDescription>
                </CardHeader>
                <CardContent className="text-sm">
                  <span className="font-medium">You get: </span><span className="text-muted-foreground">{p.produces}.</span>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-semibold tracking-tight">Six outcomes it helps you reach</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Everything in the app is organised around these, in plain terms rather than technical topics.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MISSIONS.map((m) => (
            <Card key={m.id} className="shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{m.name}</CardTitle>
                <CardDescription>{m.promise}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl gap-6 px-4 py-16 md:grid-cols-2">
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Free</p>
            <CardTitle>Diagnostic and overview</CardTitle>
            <CardDescription>Use it without signing up. Create an account when you want to keep the result.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {PLAN_FEATURES.free.map((item) => (
                <li key={item} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />{item}</li>
              ))}
            </ul>
            <Button asChild className="mt-6"><Link to="/try">Run the diagnostic</Link></Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Pro</p>
            <CardTitle>Design, test and publish</CardTitle>
            <CardDescription>Price to be confirmed. Upgrade checkout is not connected yet — you can join the waitlist from the product.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {PLAN_FEATURES.pro.map((item) => (
                <li key={item} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />{item}</li>
              ))}
            </ul>
            <Button asChild variant="outline" className="mt-6"><Link to="/signin">Sign in to manage a plan</Link></Button>
          </CardContent>
        </Card>
      </section>
    </PublicShell>
  );
}

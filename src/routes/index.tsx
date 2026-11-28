import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PublicShell } from "@/components/gov/PublicShell";
import { MISSIONS } from "@/domain/missions";
import { PLAN_FEATURES } from "@/lib/cloud/plans";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Governance OS" },
    { name: "description", content: "See where your data governance actually stands, then design the operating model to improve it." },
    { property: "og:title", content: "Governance OS" },
    { property: "og:description", content: "See where your data governance actually stands, then design the operating model to improve it." },
  ] }),
  component: Landing,
});

function Landing() {
  return (
    <PublicShell>
      <section className="mx-auto max-w-5xl px-4 pb-16 pt-12 md:pt-16">
        <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">For heads of data governance and chief data officers</p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
          See where you stand. Then make the operating model work.
        </h1>
        <p className="mt-4 max-w-2xl text-base text-muted-foreground md:text-lg">
          Answer ten workplace situations — no account needed. You get a clear view of current practice, a short list of where to start, and a 90-day plan. Sign in later if you want to save it and design the model.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg"><Link to="/try">Start the free diagnostic <ArrowRight className="h-4 w-4" /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/overview">Explore the Halvard demo</Link></Button>
        </div>
      </section>

      <section className="border-y bg-muted/30">
        <div className="mx-auto grid max-w-5xl gap-4 px-4 py-12 sm:grid-cols-2 lg:grid-cols-3">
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

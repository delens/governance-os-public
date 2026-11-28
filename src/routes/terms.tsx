import { createFileRoute } from "@tanstack/react-router";
import { PublicShell } from "@/components/gov/PublicShell";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms (draft) · Governance OS" }] }),
  component: Terms,
});

function Terms() {
  return (
    <PublicShell>
      <article className="mx-auto max-w-2xl px-4 py-12">
        <p className="text-xs font-medium uppercase tracking-wider text-amber-700">Draft — to be reviewed before any public use</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Terms of use</h1>
        <p className="mt-4 text-sm text-muted-foreground">This page is a placeholder. It is not a binding agreement and must be reviewed before the product is offered to outside users.</p>
        <p className="mt-4 text-sm">Governance OS is a prototype. It is offered as-is, for evaluation, and is not a substitute for professional, legal or audit advice. Do not rely on it as the only record of your governance arrangements. Pricing for a paid plan has not been decided.</p>
        <p className="mt-4 text-sm">The Halvard Group material in the demo is fictional. You are responsible for the data you type or import, including personal data about colleagues.</p>
      </article>
    </PublicShell>
  );
}

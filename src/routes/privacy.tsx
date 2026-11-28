import { createFileRoute } from "@tanstack/react-router";
import { PublicShell } from "@/components/gov/PublicShell";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy (draft) · Governance OS" }] }),
  component: Privacy,
});

function Privacy() {
  return (
    <PublicShell>
      <article className="mx-auto max-w-2xl px-4 py-12 prose prose-sm">
        <p className="text-xs font-medium uppercase tracking-wider text-amber-700">Draft — to be reviewed before any public use</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Privacy</h1>
        <p className="mt-4 text-sm text-muted-foreground">This page is a placeholder. It is not legal advice and must be reviewed before the product is offered to outside users.</p>
        <h2 className="mt-8 text-lg font-semibold">What we intend to collect</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>Your sign-in itself (Google, GitHub, Microsoft or an emailed link) is handled by our authentication provider, which keeps the email address you sign in with. Our own tables hold only an account id, your plan, and an optional display name. We do not copy your name, photo or email into them. An email address is stored only if you choose to attach one to a diagnostic report or join the waitlist.</li>
          <li>The operating model you save in a workspace, once you have an account.</li>
          <li>Answers, optional notes and confidence values from a diagnostic you submit.</li>
        </ul>
        <h2 className="mt-8 text-lg font-semibold">What we do not intend to do</h2>
        <p className="mt-2 text-sm">We do not intend to sell personal data, or to use a diagnostic email for anything other than sending or retrieving that report and related product messages you ask for.</p>
        <h2 className="mt-8 text-lg font-semibold">Where data is stored</h2>
        <p className="mt-2 text-sm">The hosted project is in the Frankfurt region (eu-central-1). A signed-out demo can also stay only in this browser until you choose to save it.</p>
      </article>
    </PublicShell>
  );
}

import { Link } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { startProCheckout } from "@/lib/cloud/checkout";
import { stripePaymentLink } from "@/lib/cloud/config";
import { canUse, FEATURE_COPY, showProUi, type Feature } from "@/lib/cloud/plans";
import { useAuth } from "@/lib/cloud/session";
import { joinWaitlist } from "@/lib/cloud/waitlist";
import { toast } from "sonner";

export function Paywall({ feature }: { feature: Feature }) {
  const { user, profile, plan, signOut } = useAuth();
  const copy = FEATURE_COPY[feature];
  const checkoutReady = Boolean(stripePaymentLink);
  const onUpgrade = () => {
    if (!user) return;
    const result = startProCheckout({ userId: user.id, email: profile?.email ?? user.email ?? null });
    if (!result.ok) toast.message(result.reason);
  };
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg items-center px-2 py-10">
      <Card className="w-full">
        <CardHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-muted">
            <Lock className="h-4 w-4" aria-hidden />
          </div>
          <CardTitle>{copy.title} is part of Pro</CardTitle>
          <CardDescription>
            {copy.body} You are on the {plan === "free" ? "Free" : plan} plan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {checkoutReady ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button onClick={onUpgrade}>Upgrade to Pro</Button>
              <Button asChild variant="outline"><Link to="/overview">Back to Overview</Link></Button>
            </div>
          ) : (
            <WaitlistForm defaultEmail={profile?.email ?? user?.email ?? ""} />
          )}
        </CardContent>
        <div className="mx-6 mb-4 rounded-md border bg-muted/40 p-3 text-xs leading-relaxed">
          <span className="font-medium">Demo or Free?</span> The demo company is fully open without an account, so you can see every page. Signed in on Free, your own workspace includes the quick diagnostic and the overview.{" "}
          {user ? <button type="button" className="underline underline-offset-2" onClick={() => void signOut()}>Sign out and explore the demo</button> : <Link to="/overview" className="underline underline-offset-2">Explore the demo</Link>}
        </div>
        <p className="px-6 pb-6 text-xs text-muted-foreground">
          {checkoutReady
            ? "The Pro price is a placeholder until it is decided. Checkout uses a test-mode payment link once one is connected."
            : "Pro is not for sale yet. Join the waitlist and we will write when it is ready. There is no price to accept today."}
        </p>
      </Card>
    </div>
  );
}

export function WaitlistForm({ defaultEmail = "", source = "pro" }: { defaultEmail?: string; source?: string }) {
  const [email, setEmail] = useState(defaultEmail);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await joinWaitlist(email, source);
      setDone(true);
      toast.success("You are on the waitlist");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not join the waitlist");
    } finally {
      setBusy(false);
    }
  };
  if (done) {
    return <p className="text-sm text-muted-foreground">Thank you. We will use this address only to tell you when Pro is available.</p>;
  }
  return (
    <form className="space-y-3" onSubmit={(e) => void onSubmit(e)}>
      <p className="text-sm font-medium">Pro coming soon — join the waitlist</p>
      <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" aria-label="Waitlist email" />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Join the waitlist"}</Button>
        <Button asChild variant="outline"><Link to="/overview">Back to Overview</Link></Button>
      </div>
    </form>
  );
}

export function FeatureGate({ feature, children }: { feature: Feature; children: ReactNode }) {
  const { plan } = useAuth();
  if (!showProUi() || canUse(plan, feature)) return children;
  return <Paywall feature={feature} />;
}

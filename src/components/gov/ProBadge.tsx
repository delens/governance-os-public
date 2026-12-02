import { Lock } from "lucide-react";
import { useAuth } from "@/lib/cloud/session";
import { canUse, featureForPath, showProUi } from "@/lib/cloud/plans";

/** Small "Pro" tag next to a link whose page the signed-in plan does not include. */
export function ProBadge({ to }: { to: string }) {
  const { plan } = useAuth();
  if (!showProUi()) return null;
  const f = featureForPath(to);
  if (!f || canUse(plan, f)) return null;
  return <span className="ml-1 inline-flex items-center gap-0.5 rounded bg-muted px-1 text-[10px] font-medium text-muted-foreground" aria-label="Part of Pro"><Lock className="h-2.5 w-2.5" />Pro</span>;
}

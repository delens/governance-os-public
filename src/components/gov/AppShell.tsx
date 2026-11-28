import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LayoutDashboard, ClipboardCheck, Network, Settings2, PlayCircle, ShieldCheck, FileText, AlertTriangle, Download, RotateCcw, LayoutGrid, BookOpen, Route as RouteIcon, Megaphone, Shield, LogIn, LogOut } from "lucide-react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, SidebarInset } from "@/components/ui/sidebar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useGov } from "@/store/model";
import { download } from "./ui";
import { toast } from "sonner";
import { useAuth } from "@/lib/cloud/session";
import { canUse, featureForPath, planLabel } from "@/lib/cloud/plans";
import { FeatureGate } from "./Paywall";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { ImportLocalDialog } from "./ImportLocalDialog";
import { startProCheckout } from "@/lib/cloud/checkout";

const STAND = [
  { to: "/assess", title: "Diagnose", icon: ClipboardCheck },
] as const;
const WORK = [
  { to: "/missions", title: "Missions", icon: LayoutGrid },
  { to: "/design", title: "Operating model", icon: Network },
  { to: "/configure", title: "Controls & KPIs", icon: Settings2 },
  { to: "/catalog", title: "Catalogue", icon: BookOpen },
  { to: "/dq-issues", title: "Quality", icon: AlertTriangle },
  { to: "/protect", title: "Responsible use", icon: Shield },
  { to: "/change", title: "Adoption", icon: Megaphone },
] as const;
const PLAN = [
  { to: "/roadmap", title: "Roadmap", icon: RouteIcon },
  { to: "/simulate", title: "Stress-test", icon: PlayCircle },
  { to: "/validate", title: "Review", icon: ShieldCheck },
  { to: "/implement", title: "Blueprint", icon: FileText },
] as const;

function AppSidebar() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  return (
    <Sidebar collapsible="icon" className="print:hidden">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-1 py-1.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-sidebar-primary font-mono text-xs font-bold text-sidebar-primary-foreground">GO</div>
          <div className="truncate text-sm font-semibold text-sidebar-accent-foreground group-data-[collapsible=icon]:hidden">Governance OS</div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup><SidebarGroupContent><SidebarMenu>
          <SidebarMenuItem><SidebarMenuButton asChild isActive={path === "/overview"} tooltip="Overview"><Link to="/overview"><LayoutDashboard /><span>Overview</span></Link></SidebarMenuButton></SidebarMenuItem>
        </SidebarMenu></SidebarGroupContent></SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>See where you stand</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>
            {STAND.map((f) => (
              <SidebarMenuItem key={f.to}><SidebarMenuButton asChild isActive={path === f.to} tooltip={f.title}>
                <Link to={f.to}><f.icon /><span>{f.title}</span></Link>
              </SidebarMenuButton></SidebarMenuItem>
            ))}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Do the work</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>
            {WORK.map((f) => (
              <SidebarMenuItem key={f.to}><SidebarMenuButton asChild isActive={path === f.to} tooltip={f.title}>
                <Link to={f.to}><f.icon /><span>{f.title}</span></Link>
              </SidebarMenuButton></SidebarMenuItem>
            ))}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Plan & prove</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>
            {PLAN.map((f) => (
              <SidebarMenuItem key={f.to}><SidebarMenuButton asChild isActive={path === f.to} tooltip={f.title}>
                <Link to={f.to}><f.icon /><span>{f.title}</span></Link>
              </SidebarMenuButton></SidebarMenuItem>
            ))}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const reset = useGov((s) => s.resetDemo);
  const model = useGov((s) => s.model);
  const path = useRouterState({ select: (r) => r.location.pathname });
  const { user, profile, plan, current, signOut } = useAuth();
  const feature = featureForPath(path);
  const canExport = canUse(plan, "blueprint-export");
  const subtitle = current?.name ?? (user ? "No workspace selected" : "Halvard Group · Enterprise Data Office");

  const body = feature && feature !== "quick-diagnostic"
    ? <FeatureGate feature={feature}>{children}</FeatureGate>
    : children;

  return (
    <SidebarProvider>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
      <AppSidebar />
      <SidebarInset>
        {plan === "demo" && (
          <div className="print:hidden border-b bg-muted/60 px-3 py-1.5 text-center text-xs text-muted-foreground">
            You are in the local demo. <Link to="/signin" className="font-medium text-foreground underline-offset-2 hover:underline">Sign in</Link> to save your work, or <Link to="/try" className="font-medium text-foreground underline-offset-2 hover:underline">run the free diagnostic</Link> without an account.
          </div>
        )}
        <header className="sticky top-0 z-10 flex h-12 items-center gap-3 border-b bg-background/95 px-3 backdrop-blur print:hidden">
          <SidebarTrigger />
          <div className="min-w-0 flex-1">
            <span className="text-sm font-semibold">Governance OS</span>
            <span className="ml-2 hidden text-xs text-muted-foreground sm:inline">{subtitle}</span>
          </div>
          <span className="hidden rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground md:inline">{planLabel(plan)}</span>
          <WorkspaceSwitcher />
          <span className="hidden font-mono text-xs text-muted-foreground lg:inline">model v{model.version}</span>
          {plan === "demo" && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="ghost" size="sm"><RotateCcw className="h-4 w-4" />Reset demo</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Reset demo data?</AlertDialogTitle><AlertDialogDescription>All edits, assessment answers, simulation runs and DQ issues will be replaced by the Halvard Group demo seed.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => { reset(); toast.success("Demo reset"); }}>Reset</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          {canExport ? (
            <Button size="sm" onClick={() => download(`governance-model-v${model.version}.json`, JSON.stringify(model, null, 2))}><Download className="h-4 w-4" />Export JSON</Button>
          ) : null}
          {user ? (
            <div className="flex items-center gap-1">
              {plan === "free" && (
                <Button size="sm" variant="outline" onClick={() => {
                  const result = startProCheckout({ userId: user.id, email: profile?.email ?? user.email ?? null });
                  if (!result.ok) toast.message(result.reason);
                }}>Upgrade</Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => void signOut()} title={profile?.email ?? user.email ?? "Sign out"}>
                <LogOut className="h-4 w-4" />Sign out
              </Button>
            </div>
          ) : (
            <Button asChild size="sm" variant="outline"><Link to="/signin"><LogIn className="h-4 w-4" />Sign in</Link></Button>
          )}
        </header>
        <main id="main-content" tabIndex={-1} className="flex-1 p-4 outline-none md:p-6">{body}</main>
      </SidebarInset>
      <ImportLocalDialog />
    </SidebarProvider>
  );
}

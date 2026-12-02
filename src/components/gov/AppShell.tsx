import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Lock, ClipboardCheck, Network, Settings2, PlayCircle, ShieldCheck, FileText, AlertTriangle, Download, RotateCcw, LayoutGrid, BookOpen, Route as RouteIcon, Megaphone, Shield, Bot, LogIn, LogOut, Compass, HelpCircle } from "lucide-react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, SidebarInset } from "@/components/ui/sidebar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useGov, useIsOwn } from "@/store/model";
import { download } from "@/lib/gov-utils";
import { toast } from "sonner";
import { useAuth } from "@/lib/cloud/session";
import { fileSlug } from "@/domain/engine/helpers";
import { canUse, featureForPath, planLabel } from "@/lib/cloud/plans";
import { FeatureGate } from "./Paywall";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { ImportLocalDialog } from "./ImportLocalDialog";
import { startProCheckout } from "@/lib/cloud/checkout";
import { TourDialog } from "./Tour";
import { openTour } from "./tour-events";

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
  { to: "/ai-rules", title: "AI data rules", icon: Bot },
  { to: "/change", title: "Adoption", icon: Megaphone },
] as const;
const PLAN = [
  { to: "/roadmap", title: "Roadmap", icon: RouteIcon },
  { to: "/simulate", title: "Stress-test", icon: PlayCircle },
  { to: "/validate", title: "Review", icon: ShieldCheck },
  { to: "/implement", title: "Blueprint", icon: FileText },
] as const;

type NavItem = { to: string; title: string; icon: typeof Lock };

/** One menu entry; shows a Pro lock when the signed-in plan does not include the page. */
function NavLink({ f, path }: { f: NavItem; path: string }) {
  const { plan } = useAuth();
  const feature = featureForPath(f.to);
  const locked = feature !== null && !canUse(plan, feature);
  return (
    <SidebarMenuItem><SidebarMenuButton asChild isActive={path === f.to} tooltip={locked ? `${f.title} (Pro)` : f.title}>
      <Link to={f.to}><f.icon /><span>{f.title}</span>{locked && <span className="ml-auto flex items-center gap-0.5 rounded bg-muted px-1 text-[10px] font-medium text-muted-foreground" aria-label="Part of Pro"><Lock className="!h-2.5 !w-2.5" />Pro</span>}</Link>
    </SidebarMenuButton></SidebarMenuItem>
  );
}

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
          <SidebarMenuItem><SidebarMenuButton asChild isActive={path === "/overview"} tooltip="Start here: your progress and next step"><Link to="/overview"><Compass /><span>Start here</span></Link></SidebarMenuButton></SidebarMenuItem>
        </SidebarMenu></SidebarGroupContent></SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>1 · Diagnose</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>
            {STAND.map((f) => <NavLink key={f.to} f={f} path={path} />)}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>2 · Design</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>
            {WORK.map((f) => <NavLink key={f.to} f={f} path={path} />)}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>3 · Plan</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>
            {PLAN.map((f) => <NavLink key={f.to} f={f} path={path} />)}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Help</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>
            <SidebarMenuItem><SidebarMenuButton asChild isActive={path === "/glossary"} tooltip="Glossary"><Link to="/glossary"><BookOpen /><span>Glossary</span></Link></SidebarMenuButton></SidebarMenuItem>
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
  const own = useIsOwn();
  const subtitle = current?.name ?? (user ? "No workspace selected" : own ? "My own model" : "Demo company: Halvard Group");

  const body = feature && feature !== "quick-diagnostic"
    ? <FeatureGate feature={feature}>{children}</FeatureGate>
    : children;

  return (
    <SidebarProvider>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2 focus:shadow">Skip to content</a>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        {plan === "demo" && (
          <div className="print:hidden border-b bg-muted/60 px-3 py-1.5 text-center text-xs text-muted-foreground">
            {own ? "This is your own model, saved in this browser." : "You are looking at the Halvard Group demo — a made-up manufacturer, already filled in."} <Link to="/signin" className="font-medium text-foreground underline-offset-2 hover:underline">Sign in</Link> to keep work safe, or <Link to="/try" className="font-medium text-foreground underline-offset-2 hover:underline">assess your own company</Link> (three short questions) when you are ready.
          </div>
        )}
        <header className="sticky top-0 z-10 flex min-h-12 flex-wrap items-center gap-2 border-b bg-background/95 px-3 py-2 backdrop-blur print:hidden">
          <SidebarTrigger />
          <div className="flex min-w-0 flex-1 items-baseline">
            <span className="shrink-0 whitespace-nowrap text-sm font-semibold">Governance OS</span>
            <span className="ml-2 hidden min-w-0 truncate text-xs text-muted-foreground sm:inline">{subtitle}</span>
          </div>
          <span className="hidden rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground md:inline">{plan === "demo" ? (own ? "Local" : "Demo") : planLabel(plan)}</span>
          <WorkspaceSwitcher />
          <Button variant="ghost" size="sm" onClick={openTour} aria-label="Take the tour"><HelpCircle className="h-4 w-4" /><span className="hidden md:inline">Tour</span></Button>
          <span className="hidden font-mono text-xs text-muted-foreground lg:inline">model v{model.version}</span>
          {plan === "demo" && !own && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="ghost" size="sm"><RotateCcw className="h-4 w-4" /><span className="hidden sm:inline">Reset demo</span><span className="sr-only sm:hidden">Reset demo</span></Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Reset demo data?</AlertDialogTitle><AlertDialogDescription>All edits, assessment answers, simulation runs and DQ issues will be replaced by the Halvard Group demo seed.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => { reset(); toast.success("Demo reset"); }}>Reset</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          {canExport ? (
            <Button size="sm" onClick={() => download(`${fileSlug(model)}-governance-model-v${model.version}.json`, JSON.stringify(model, null, 2))}><Download className="h-4 w-4" /><span className="hidden sm:inline">Export JSON</span><span className="sr-only sm:hidden">Export JSON</span></Button>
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
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 p-3 outline-none sm:p-5 lg:p-6">{body}</main>
      </SidebarInset>
      <ImportLocalDialog />
      <TourDialog />
    </SidebarProvider>
  );
}

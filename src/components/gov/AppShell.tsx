import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Lock, ClipboardCheck, Network, Settings2, PlayCircle, ShieldCheck, FileText, AlertTriangle, LayoutGrid, BookOpen, Route as RouteIcon, Megaphone, Shield, Bot, LogIn, LogOut, Compass, ChevronRight, MoreHorizontal, Presentation, Info, Layers, ClipboardList } from "lucide-react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, SidebarInset } from "@/components/ui/sidebar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DEMO_EDITION_LABEL, demoIsStale, markDemoCurrent } from "@/lib/demo-freshness";
import { useGov, useIsOwn } from "@/store/model";
import { setupDone } from "@/domain/engine/fresh";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { isQuotaError, onStorageWriteFail, storageGet, storageSet } from "@/lib/safe-storage";
import { useAuth } from "@/lib/cloud/session";
import type { ModelState } from "@/domain/types";
import { canUse, featureForPath, planLabel, showProUi } from "@/lib/cloud/plans";
import { FeatureGate } from "./Paywall";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { ImportLocalDialog } from "./ImportLocalDialog";
import { startProCheckout } from "@/lib/cloud/checkout";
import { TourDialog } from "./Tour";
import { openTour } from "./tour-events";
import { OpenModelFileDialog } from "./ModelFileDialog";
import { BackupNudge } from "./BackupNudge";
import { SavedIndicator, UnsavedWarning } from "./SavedIndicator";
import { saveModelFile } from "@/lib/save-file";
import { QuickSearch } from "./QuickSearch";

const STAND = [
  { to: "/assess", title: "Diagnose", icon: ClipboardCheck },
] as const;
const DESIGN = [
  { to: "/missions", title: "Missions", icon: LayoutGrid },
  { to: "/design", title: "Operating model", icon: Network },
  { to: "/configure", title: "Controls & KPIs", icon: Settings2 },
] as const;
const DATA = [
  { to: "/catalog", title: "Catalogue", icon: BookOpen },
  { to: "/registers", title: "Registers", icon: Layers },
  { to: "/dq-issues", title: "Quality", icon: AlertTriangle },
  { to: "/ai-rules", title: "AI data rules", icon: Bot },
] as const;
/** What a data office takes to its committee: always in view, never folded (review C U5). */
const COMMITTEE = [
  { to: "/validate", title: "Review", icon: ShieldCheck },
  { to: "/pack", title: "Committee pack", icon: ClipboardList },
  { to: "/report", title: "Report", icon: Presentation },
] as const;
const USAGE = [
  { to: "/protect", title: "Responsible use", icon: Shield },
  { to: "/change", title: "Adoption", icon: Megaphone },
] as const;
const PLAN = [
  { to: "/roadmap", title: "Roadmap", icon: RouteIcon },
  { to: "/simulate", title: "Stress-test", icon: PlayCircle },
  { to: "/implement", title: "Blueprint", icon: FileText },
] as const;

type NavItem = { to: string; title: string; icon: typeof Lock };
const HELP = [
  { to: "/glossary", title: "Glossary", icon: BookOpen },
  { to: "/about", title: "About", icon: Info },
] as const;

/**
 * A menu group that folds away. Folded groups keep the menu short for a first visit; a group always opens when
 * the current page is in it, and the reader's choice is remembered in this browser.
 */
function NavGroup({ label, items, path, defaultOpen }: { label: string; items: readonly NavItem[]; path: string; defaultOpen: boolean }) {
  const key = `govos-nav-${label.toLowerCase()}`;
  const active = items.some((f) => f.to === path);
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    const saved = storageGet(key);
    if (saved !== null) setOpen(saved === "1");
  }, [key]);
  const shown = open || active;
  const toggle = () => { const v = !shown; setOpen(v); storageSet(key, v ? "1" : "0"); };
  return (
    <SidebarGroup>
      <SidebarGroupLabel asChild>
        <button type="button" onClick={toggle} aria-expanded={shown} className="flex w-full items-center justify-between hover:text-sidebar-foreground">
          <span>{label}</span>
          <span className="flex items-center gap-1 text-xs font-normal">{!shown && items.length}<ChevronRight className={cn("!h-3 !w-3 transition-transform", shown && "rotate-90")} /></span>
        </button>
      </SidebarGroupLabel>
      <SidebarGroupContent className={cn(!shown && "hidden group-data-[collapsible=icon]:block")}><SidebarMenu>
        {items.map((f) => <NavLink key={f.to} f={f} path={path} />)}
      </SidebarMenu></SidebarGroupContent>
    </SidebarGroup>
  );
}

/** One menu entry; shows a Pro lock when the signed-in plan does not include the page. */
function NavLink({ f, path }: { f: NavItem; path: string }) {
  const { plan } = useAuth();
  const feature = featureForPath(f.to);
  const locked = showProUi() && feature !== null && !canUse(plan, feature);
  return (
    <SidebarMenuItem><SidebarMenuButton asChild isActive={path === f.to} tooltip={locked ? `${f.title} (Pro)` : f.title}>
      <Link to={f.to}><f.icon /><span>{f.title}</span>{locked && <span className="ml-auto flex items-center gap-0.5 rounded bg-muted px-1 text-xs font-medium text-muted-foreground" aria-label="Part of Pro"><Lock className="!h-2.5 !w-2.5" />Pro</span>}</Link>
    </SidebarMenuButton></SidebarMenuItem>
  );
}

function AppSidebar() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const ready = setupDone(useGov((s) => s.model));
  // Before any system or named owner exists the output pages are grouped as "Outputs" with a hint; they stay one click away.
  const dataItems = ready ? DATA : DATA.filter((f) => f.to !== "/ai-rules");
  const committeeItems: readonly NavItem[] = ready ? COMMITTEE : [...COMMITTEE, ...DATA.filter((f) => f.to === "/ai-rules")];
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
          {STAND.map((f) => <NavLink key={f.to} f={f} path={path} />)}
        </SidebarMenu></SidebarGroupContent></SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Design</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>
            {DESIGN.map((f) => <NavLink key={f.to} f={f} path={path} />)}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Data</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu>
            {dataItems.map((f) => <NavLink key={f.to} f={f} path={path} />)}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>{ready ? "Committee" : "Outputs"}</SidebarGroupLabel>
          {!ready && <p data-testid="outputs-hint" className="px-2 pb-1 text-xs text-sidebar-foreground/70 group-data-[collapsible=icon]:hidden">Ready after setup: add a system and name an owner.</p>}
          <SidebarGroupContent><SidebarMenu>
            {committeeItems.map((f) => <NavLink key={f.to} f={f} path={path} />)}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <NavGroup label="Use & adoption" items={USAGE} path={path} defaultOpen={false} />
        <NavGroup label="Plan" items={PLAN} path={path} defaultOpen={false} />
        <NavGroup label="Help" items={HELP} path={path} defaultOpen={false} />
      </SidebarContent>
    </Sidebar>
  );
}


function HeaderMenu({ canExport, model, own, plan, reset, readOnly, workspaceName }: { canExport: boolean; model: ModelState; own: boolean; plan: string; reset: () => void; readOnly: boolean; workspaceName: string | null }) {
  const [resetOpen, setResetOpen] = useState(false);
  const [openFile, setOpenFile] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="More"><MoreHorizontal className="h-4 w-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={openTour}>Take the tour</DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/pack">Committee pack (print)</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/report">Steering committee report</Link></DropdownMenuItem>
          {canExport && <DropdownMenuItem onClick={() => saveModelFile(model)}>Save to file</DropdownMenuItem>}
          {!readOnly && <DropdownMenuItem onClick={() => setOpenFile(true)}>Open from file…</DropdownMenuItem>}
          {!readOnly && <DropdownMenuItem asChild><Link to="/import">Import from a spreadsheet…</Link></DropdownMenuItem>}
          <DropdownMenuItem asChild><Link to="/export" hash="compare">What changed since a saved file…</Link></DropdownMenuItem>
          {plan === "demo" && !own && <DropdownMenuItem onClick={() => setResetOpen(true)}>Reset demo</DropdownMenuItem>}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link to="/about">About Governance OS</Link></DropdownMenuItem>
          <div className="px-2 py-1.5 font-mono text-xs text-muted-foreground">Model v{model.version}</div>
        </DropdownMenuContent>
      </DropdownMenu>
      <OpenModelFileDialog open={openFile} onOpenChange={setOpenFile} workspaceName={workspaceName} />
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Reset demo data?</AlertDialogTitle><AlertDialogDescription>All edits, assessment answers, stress-test runs and DQ issues will be replaced by the Halvard Group demo seed.</AlertDialogDescription><UnsavedWarning model={model} canExport={canExport} /></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => { reset(); toast.success("Demo reset"); }}>Reset</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const reset = useGov((s) => s.resetDemo);
  const model = useGov((s) => s.model);
  const path = useRouterState({ select: (r) => r.location.pathname });
  const notFound = useRouterState({ select: (r) => r.matches.some((x) => x.status === "notFound" || (x as { globalNotFound?: boolean }).globalNotFound === true) });
  const { user, profile, plan, current, signOut } = useAuth();
  const feature = featureForPath(path);
  const canExport = canUse(plan, "blueprint-export");
  const own = useIsOwn();
  const subtitle = current?.name ?? (user ? "No workspace selected" : own ? (model.orgName?.trim() || "My own model") : "Demo company: Halvard Group");
  // Only a browser-saved demo can be stale; cloud workspaces keep their own copy.
  const [staleDemo, setStaleDemo] = useState(false);
  useEffect(() => { setStaleDemo(demoIsStale(plan === "demo" && !own && !user)); }, [model, own, user, plan]);
  // A save the browser refused (full or blocked storage): say so once a minute, with the way out.
  useEffect(() => {
    let last = 0;
    return onStorageWriteFail((_key, e) => {
      if (Date.now() - last < 60000) return;
      last = Date.now();
      toast.error(isQuotaError(e) ? "This browser's storage is full: your last change is not saved" : "This browser is not saving your changes", {
        id: "storage-write-fail", duration: 12000,
        description: "Save the model to a file now so nothing is lost, then free some space or allow site storage for this page.",
        action: { label: "Save to file", onClick: () => saveModelFile(useGov.getState().model) },
      });
    });
  }, []);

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
            {/* One short line: what this model is. Sign in sits in the header and the check on Start here, so they are not repeated. */}
            {own ? <>Your own model, saved in this browser only.<span className="hidden sm:inline"> Keep a copy with ⋯ then Save to file.</span></> : <>Halvard Group demo: a made-up manufacturer, already filled in. Edit anything.</>}
          </div>
        )}
        {staleDemo && (
          <div data-testid="stale-demo" role="status" className="print:hidden flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-b border-warning/40 bg-warning/15 px-3 py-2 text-center text-xs text-warning-foreground">
            <span>This demo was saved in your browser before the {DEMO_EDITION_LABEL} update, so some numbers differ from the current demo. Refreshing replaces your edits to the demo.</span>
            <span className="flex gap-2">
              <Button size="sm" className="h-7 text-xs" onClick={() => { reset(); setStaleDemo(false); toast.success("Demo data refreshed"); }}>Refresh demo data</Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { markDemoCurrent(); setStaleDemo(false); }}>Keep my copy</Button>
            </span>
          </div>
        )}
        <header className="sticky top-0 z-10 flex min-h-12 flex-wrap items-center gap-2 border-b bg-background/95 px-3 py-2 backdrop-blur print:hidden">
          <SidebarTrigger className="h-9 w-9 sm:h-7 sm:w-7" />
          <div className="flex min-w-0 flex-1 items-baseline">
            <span className="shrink-0 whitespace-nowrap text-sm font-semibold">Governance OS</span>
            <span className="ml-2 hidden min-w-0 truncate text-xs text-muted-foreground sm:inline">{subtitle}</span>
          </div>
          {plan !== "demo" && showProUi() ? <span className="hidden rounded border px-1.5 py-0.5 font-mono text-xs uppercase tracking-wide text-muted-foreground md:inline">{planLabel(plan)}</span> : null}
          <QuickSearch />
          {!user && <SavedIndicator model={model} canExport={canExport} hideWhenNudging={own && canExport} />}
          {own && !user && canExport && <BackupNudge model={model} />}
          <WorkspaceSwitcher />
          {user ? (
            <div className="flex items-center gap-1">
              {showProUi() && plan === "free" && (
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
          <HeaderMenu canExport={canExport} model={model} own={own} plan={plan} reset={reset} readOnly={current?.role === "viewer"} workspaceName={current?.name ?? null} />
        </header>
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 p-3 outline-none sm:p-5 lg:p-6">{body}</main>
      </SidebarInset>
      <ImportLocalDialog />
      <TourDialog suppressAuto={notFound} />
    </SidebarProvider>
  );
}

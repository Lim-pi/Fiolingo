import { Link, useLocation } from "wouter";
import { Compass, Home, LibraryBig, List, Play, Globe, Menu, Search, Settings, Trophy, Users, X, LogIn, LogOut, UserRound, ChevronsUpDown, CircleHelp } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { useAuth } from "@workspace/auth-web";
import { BadgeToaster } from "@/components/badge-toaster";
import { ReminderNotifier } from "@/components/reminder-notifier";
import { BrandMark } from "@/components/brand-mark";
import { openTour } from "@/components/tour";

function AccountMenu({ onNavigate, compact = false }: { onNavigate?: () => void; compact?: boolean }) {
  const [, setLocation] = useLocation();
  const { user, isLoading, isAuthenticated, login, logout } = useAuth();
  if (isLoading) return <p className="px-3 py-2 text-xs text-muted-foreground">Checking sign-in…</p>;
  if (!isAuthenticated) {
    return (
      <button
        type="button"
        onClick={() => login(`${window.location.pathname}${window.location.search}`)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-pill px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
      >
        <LogIn className="h-4 w-4" />
        <span>Sign in</span>
      </button>
    );
  }
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Your account";
  const initial = (user?.firstName?.[0] ?? "U").toUpperCase();
  const go = (href: string) => () => {
    onNavigate?.();
    setLocation(href);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className={cn(
            "flex cursor-pointer items-center gap-3 rounded-pill text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent/50",
            compact ? "p-1" : "w-full px-3 py-2",
          )}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{initial}</span>
          {!compact && (
            <>
              <span className="min-w-0 flex-1 truncate text-left font-medium">{name}</span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={compact ? "end" : "start"} side={compact ? "bottom" : "top"} className="w-56">
        <DropdownMenuItem onSelect={go("/account")}><UserRound className="mr-2 h-4 w-4" />Account</DropdownMenuItem>
        <DropdownMenuItem onSelect={go("/friends")}><Users className="mr-2 h-4 w-4" />Friends</DropdownMenuItem>
        <DropdownMenuItem onSelect={go("/badges")}><Trophy className="mr-2 h-4 w-4" />Badges</DropdownMenuItem>
        <DropdownMenuItem onSelect={go("/settings")}><Settings className="mr-2 h-4 w-4" />Settings</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => { onNavigate?.(); openTour(); }}><CircleHelp className="mr-2 h-4 w-4" />Take the tour</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => logout()}><LogOut className="mr-2 h-4 w-4" />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { href: "/", label: "Dashboard", icon: Home },
    { href: "/languages", label: "Languages", icon: Globe },
    { href: "/discover", label: "Discover", icon: Compass },
    { href: "/practice", label: "Practice", icon: Play },
    { href: "/questions", label: "Questions", icon: List },
    { href: "/library", label: "Library", icon: LibraryBig },
  ];

  const NavLinks = () => (
    <nav className="flex-1 px-4 space-y-1">
      {navItems.map((item) => {
        const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
        return (
          <Link key={item.href} href={item.href}>
            <div
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-pill text-sm font-medium transition-colors cursor-pointer",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </div>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-pill focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground">Skip to content</a>
      <BadgeToaster />
      {isAuthenticated && user && <ReminderNotifier userId={user.id} />}
      {/* Desktop sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen w-64 border-r border-border bg-gradient-to-b from-sidebar/90 to-sidebar/60 backdrop-blur-md flex-col shrink-0 relative overflow-hidden rings-bl">
        <div className="flex items-center gap-3 p-6 text-sidebar-foreground">
          <BrandMark className="h-8 w-8" />
          <span className="font-serif font-bold text-xl tracking-tight">Fiolingo</span>
          <Link href="/search" aria-label="Search" title="Search" className={cn("ml-auto rounded-pill p-1.5 transition-colors hover:bg-sidebar-accent/60", location.startsWith("/search") ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:text-sidebar-foreground")}>
            <Search className="h-4 w-4" />
          </Link>
        </div>
        <NavLinks />
        <div className="mt-auto border-t border-border p-3">
          <AccountMenu />
        </div>
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile drawer */}
      <aside className={cn(
        "fixed top-0 left-0 h-full w-64 bg-sidebar/95 backdrop-blur-md border-r border-border flex flex-col z-50 transition-transform duration-200 md:hidden",
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-6 flex items-center justify-between text-sidebar-foreground">
          <div className="flex items-center gap-3">
            <BrandMark className="h-8 w-8" />
            <span className="font-serif font-bold text-xl tracking-tight">Fiolingo</span>
          </div>
          <button
            className="text-muted-foreground hover:text-foreground"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <NavLinks />
        <div className="mt-auto border-t border-border p-3">
          <AccountMenu onNavigate={() => setMobileOpen(false)} />
        </div>
      </aside>

      <main id="main" tabIndex={-1} className="flex-1 overflow-auto min-w-0 focus:outline-none">
        {/* Mobile top bar */}
        <div className="md:hidden sticky top-0 z-30 flex items-center gap-3 px-4 h-14 border-b border-border bg-card/80 backdrop-blur-md">
          <button
            onClick={() => setMobileOpen(true)}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <BrandMark className="h-7 w-7" />
            <span className="font-serif font-bold text-lg tracking-tight">Fiolingo</span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Link href="/search" aria-label="Search" className="rounded-pill p-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
              <Search className="h-5 w-5" />
            </Link>
            <AccountMenu compact />
          </div>
        </div>
        <div className="max-w-5xl mx-auto p-4 md:p-8">
          {children}
          <footer className="mt-12 flex flex-wrap gap-x-4 gap-y-1 border-t pt-4 text-xs text-muted-foreground">
            <Link href="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground hover:underline">Terms</Link>
            <a href="mailto:fiolingo.dense598@dralias.com" className="hover:text-foreground hover:underline">Contact</a>
          </footer>
        </div>
      </main>
    </div>
  );
}

import { Link, useLocation } from "wouter";
import { Home, LibraryBig, List, Play, BookOpen, Globe, Menu, Search, Trophy, Users, X, LogIn, LogOut, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { useAuth } from "@workspace/auth-web";
import { BadgeToaster } from "@/components/badge-toaster";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isLoading, isAuthenticated, login, logout } = useAuth();
  const returnTo = `${window.location.pathname}${window.location.search}`;
  const handleAuthAction = () => isAuthenticated ? logout() : login(returnTo);

  const navItems = [
    { href: "/", label: "Dashboard", icon: Home },
    { href: "/languages", label: "Languages", icon: Globe },
    { href: "/practice", label: "Practice", icon: Play },
    { href: "/questions", label: "Questions", icon: List },
    { href: "/library", label: "Library", icon: LibraryBig },
    { href: "/search", label: "Search", icon: Search },
    { href: "/badges", label: "Badges", icon: Trophy },
    { href: "/friends", label: "Friends", icon: Users },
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
                "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer",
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
      <BadgeToaster />
      {/* Desktop sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen w-64 border-r border-border bg-sidebar flex-col shrink-0">
        <div className="p-6 flex items-center gap-3 text-sidebar-foreground">
          <BookOpen className="h-6 w-6 text-primary" />
          <span className="font-serif font-bold text-xl tracking-tight">Fiolingo</span>
        </div>
        <NavLinks />
        <div className="mt-auto border-t border-border p-4">
          <Link href="/account">
            <div
              onClick={() => setMobileOpen(false)}
              className={cn(
                "mb-2 flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                location === "/account"
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
              )}
            >
              <UserRound className="h-4 w-4" />
              Account
            </div>
          </Link>
          {isLoading ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">Checking sign-in…</p>
          ) : (
            <button
              type="button"
              onClick={handleAuthAction}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
            >
              {isAuthenticated ? <LogOut className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
              <span>{isAuthenticated ? (user?.firstName || "Sign out") : "Sign in"}</span>
            </button>
          )}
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
        "fixed top-0 left-0 h-full w-64 bg-sidebar border-r border-border flex flex-col z-50 transition-transform duration-200 md:hidden",
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-6 flex items-center justify-between text-sidebar-foreground">
          <div className="flex items-center gap-3">
            <BookOpen className="h-6 w-6 text-primary" />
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
        <div className="mt-auto border-t border-border p-4">
          <Link href="/account">
            <div
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                location === "/account"
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
              )}
            >
              <UserRound className="h-4 w-4" />
              Account
            </div>
          </Link>
        </div>
      </aside>

      <main className="flex-1 overflow-auto min-w-0">
        {/* Mobile top bar */}
        <div className="md:hidden sticky top-0 z-30 flex items-center gap-3 px-4 h-14 border-b border-border bg-card">
          <button
            onClick={() => setMobileOpen(true)}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <span className="font-serif font-bold text-lg tracking-tight">Fiolingo</span>
          </div>
          {!isLoading && (
            <button
              type="button"
              onClick={handleAuthAction}
              aria-label={isAuthenticated ? "Sign out" : "Sign in"}
              className="ml-auto flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              {isAuthenticated ? <LogOut className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
              <span>{isAuthenticated ? "Sign out" : "Sign in"}</span>
            </button>
          )}
        </div>
        <div className="max-w-5xl mx-auto p-4 md:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}

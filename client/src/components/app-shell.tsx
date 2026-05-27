import { Link, useLocation } from "wouter";
import { Logo } from "./logo";
import { useTheme } from "./theme-provider";
import { Button } from "@/components/ui/button";
import { Sun, Moon, LayoutGrid, Compass, Menu, LogOut } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Trip } from "@shared/schema";
import { tripStatusBadge } from "@/lib/utils-app";
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { signOut, firebaseClientEnabled } from "@/lib/firebaseClientStore";

function NavLink({ href, active, children, testId, onClick }: {
  href: string; active: boolean; children: React.ReactNode; testId: string; onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      data-testid={testId}
      className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm hover-elevate active-elevate-2 ${
        active ? "bg-sidebar-accent text-foreground font-medium" : "text-muted-foreground"
      }`}
    >
      {children}
    </Link>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const [loc] = useLocation();
  const { data: trips = [] } = useQuery<Trip[]>({ queryKey: ["/api/trips"] });

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
      <div className="px-4 pt-5 pb-4 border-b border-sidebar-border">
        <Link href="/" onClick={onNavigate} data-testid="link-home" className="inline-flex">
          <Logo size={28} withWordmark />
        </Link>
      </div>

      <nav className="px-3 py-3 space-y-0.5">
        <NavLink
          href="/"
          active={loc === "/" || loc.startsWith("/trips/")}
          testId="nav-trips"
          onClick={onNavigate}
        >
          <LayoutGrid className="size-4" /> All Trips
        </NavLink>
      </nav>

      <div className="px-4 mt-2 mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
        Trips
      </div>
      <div className="px-3 space-y-0.5 overflow-y-auto scroll-soft flex-1">
        {trips
          .slice()
          .sort((a, b) => a.startDate.localeCompare(b.startDate))
          .map(t => {
            const isActive = loc === `/trips/${t.id}`;
            const badge = tripStatusBadge(t);
            return (
              <Link
                key={t.id}
                href={`/trips/${t.id}`}
                onClick={onNavigate}
                data-testid={`nav-trip-${t.id}`}
                className={`group flex items-start gap-2.5 px-3 py-2 rounded-md hover-elevate active-elevate-2 ${
                  isActive ? "bg-sidebar-accent" : ""
                }`}
              >
                <span className={`mt-1 size-2 rounded-full cover-${t.coverColor}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm truncate" data-testid={`text-trip-name-${t.id}`}>{t.name}</div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {t.destination} · {badge.label}
                  </div>
                </div>
              </Link>
            );
          })}
      </div>

      <div className="border-t border-sidebar-border p-3 space-y-1">
        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
          <Compass className="size-3.5" />
          <span>Pack light. Travel well.</span>
        </div>
        {firebaseClientEnabled && (
          <button
            type="button"
            onClick={() => { signOut(); if (onNavigate) onNavigate(); }}
            className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
            data-testid="button-sign-out"
          >
            <LogOut className="size-3.5" />
            <span>Sign out</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function AppShell({ children, title, subtitle, actions }: {
  children: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const { theme, toggle } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 shrink-0">
        <SidebarContent />
      </aside>

      <div className="flex flex-col flex-1 min-w-0">
        <header className="sticky top-0 z-30 backdrop-blur bg-background/85 border-b border-border">
          <div className="flex items-center gap-3 px-4 md:px-8 h-14">
            {/* Mobile menu wrapped in its own Sheet */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden" data-testid="button-mobile-menu" aria-label="Open menu">
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-72">
                <SheetHeader className="sr-only">
                  <SheetTitle>Navigation</SheetTitle>
                </SheetHeader>
                <SidebarContent onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <div className="flex-1 min-w-0">
              {title && (
                <div className="text-[15px] font-semibold leading-tight truncate" data-testid="text-page-title">{title}</div>
              )}
              {subtitle && (
                <div className="text-xs text-muted-foreground truncate">{subtitle}</div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {actions}
              <Button
                variant="ghost"
                size="icon"
                onClick={toggle}
                aria-label="Toggle theme"
                data-testid="button-toggle-theme"
              >
                {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </Button>
            </div>
          </div>
        </header>
        <main className="flex-1 paper-grain">{children}</main>
      </div>
    </div>
  );
}

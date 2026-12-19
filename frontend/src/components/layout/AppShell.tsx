import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, MessagesSquare, Moon, Sun } from "lucide-react";
import { LogoMark } from "@/components/common/Logo";
import { SimulatedTag } from "@/components/common/badges";
import { RoleSwitcher } from "@/components/layout/RoleSwitcher";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { apiConfig } from "@/services/api";

const NAV = [
  { to: "/", label: "Assistant", icon: MessagesSquare, exact: true },
] as const;

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {NAV.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          activeOptions={{ exact: item.exact }}
          {...(onNavigate ? { onClick: onNavigate } : {})}
          className="relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium shadow-[inset_0_1px_0_oklch(1_0_0/8%)] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-signal [&_svg]:text-sidebar-primary" }}
        >
          <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="min-w-0 leading-tight">
        <p className="truncate font-display text-[15px] font-semibold tracking-tight text-sidebar-foreground">LaneSure <span className="text-signal">AI</span></p>
        <p className="truncate text-[11px] text-sidebar-foreground/60">Motor claims intelligence</p>
      </div>
    </div>
  );
}

function PrototypeNote() {
  return (
    <div className="rounded-xl border border-sidebar-border bg-sidebar-accent/50 p-3 text-xs leading-relaxed text-sidebar-foreground/70">
      <p className="font-medium text-sidebar-foreground">{apiConfig.mode === "live" ? "Live answer service" : "Backend not configured"}</p>
      <p className="mt-1">Assistant requests go to the backend. Role selection uses a synthetic demo identity, not a login.</p>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightMode, setLightMode] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("light", lightMode);
    return () => document.documentElement.classList.remove("light");
  }, [lightMode]);

  return (
    <div className="app-backdrop flex h-dvh overflow-hidden">
      <aside className="hidden w-60 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar p-4 backdrop-blur-xl lg:flex">
        <Brand />
        <NavLinks />
        <div className="mt-auto">
          <PrototypeNote />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-4">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </Button>
          <p className="truncate text-sm font-semibold lg:hidden">LaneSure AI</p>
          <SimulatedTag label="Synthetic dataset" className="hidden sm:inline-flex" />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 text-muted-foreground"
              aria-label="Light mode"
              aria-pressed={lightMode}
              title={lightMode ? "Switch to dark mode" : "Switch to light mode"}
              onClick={() => setLightMode((current) => !current)}
            >
              {lightMode ? <Moon className="h-4 w-4" aria-hidden="true" /> : <Sun className="h-4 w-4" aria-hidden="true" />}
            </Button>
            <RoleSwitcher />
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="flex w-72 flex-col gap-6 border-sidebar-border bg-popover p-4 text-sidebar-foreground">
          <SheetHeader className="space-y-0 text-left">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Navigate between sections of LaneSure AI</SheetDescription>
            <Brand />
          </SheetHeader>
          <NavLinks onNavigate={() => setMenuOpen(false)} />
          <div className="mt-auto">
            <PrototypeNote />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

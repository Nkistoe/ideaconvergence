import { Link } from "react-router-dom";
import { Activity, LayoutDashboard, Settings, ShieldCheck, Sparkles, UserCircle2, Workflow } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusPill } from "@/components/omni/StatusPill";
import { useHealth } from "@/hooks/use-omni";
import { cn } from "@/lib/utils";

/** Isometric stacked-layers logo mark in violet. */
export function OmniLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden="true">
      <defs>
        <linearGradient id="omni-layer-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d9cffd" />
          <stop offset="100%" stopColor="#c4b5fd" />
        </linearGradient>
        <linearGradient id="omni-layer-mid" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
        <linearGradient id="omni-layer-bot" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#6d3fd6" />
        </linearGradient>
      </defs>
      <polygon points="16,3 29,9.5 16,16 3,9.5" fill="url(#omni-layer-top)" opacity="0.95" />
      <polygon points="16,9 29,15.5 16,22 3,15.5" fill="url(#omni-layer-mid)" opacity="0.85" />
      <polygon points="16,15 29,21.5 16,28 3,21.5" fill="url(#omni-layer-bot)" opacity="0.7" />
    </svg>
  );
}

interface OmniHeaderProps {
  className?: string;
}

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/ai", label: "Omni AI", icon: Sparkles },
  { to: "/flow", label: "Omni Flow", icon: Workflow },
  { to: "/approvals", label: "Approval centre", icon: ShieldCheck },
  { to: "/activity", label: "Agent activity", icon: Activity },
  { to: "/settings", label: "Settings", icon: Settings },
];

/** Top application header: logo, wordmark, reachability pill, settings + account. */
export function OmniHeader({ className }: OmniHeaderProps) {
  const health = useHealth();

  return (
    <header className={cn("sticky top-0 z-40 border-b border-omni-border/15 bg-omni-bg/85 backdrop-blur-xl", className)}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3">
          <OmniLogo />
          <span className="text-sm font-extrabold tracking-[0.25em]">
            <span className="text-white">OMNI</span>
            <span className="text-omni-muted/60"> DEV</span>
          </span>
        </Link>

        <div className="flex items-center gap-1.5">
          <StatusPill status={health.status} latencyMs={health.latencyMs} onClick={health.refresh} />

          <Button
            asChild
            variant="ghost"
            size="icon"
            className="text-omni-muted hover:bg-omni-violet/10 hover:text-omni-lilac"
          >
            <Link to="/settings" aria-label="Settings">
              <Settings className="h-4 w-4" />
            </Link>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-omni-muted hover:bg-omni-violet/10 hover:text-omni-lilac"
                aria-label="Account"
              >
                <UserCircle2 className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 border-omni-border/25 bg-omni-panel">
              <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-omni-muted">
                Navigate
              </DropdownMenuLabel>
              {NAV_ITEMS.map((item) => (
                <DropdownMenuItem key={item.to} asChild className="focus:bg-omni-violet/15">
                  <Link to={item.to} className="flex items-center gap-2">
                    <item.icon className="h-4 w-4 text-omni-lilac" />
                    {item.label}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator className="bg-omni-border/20" />
              <DropdownMenuItem disabled className="text-[11px] text-omni-muted">
                Local-first · no cloud account
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}

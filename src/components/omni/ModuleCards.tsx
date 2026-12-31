import { useNavigate } from "react-router-dom";
import { Check, Code2, Network, Sparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface ModuleDef {
  number: string;
  name: string;
  description: string;
  icon: LucideIcon;
  to: string;
  featured?: boolean;
}

const MODULES: ModuleDef[] = [
  {
    number: "01",
    name: "OmniIDE",
    description: "A modern, intelligent IDE for building anything.",
    icon: Code2,
    to: "/ide",
    featured: true,
  },
  {
    number: "02",
    name: "Omni AI",
    description: "Your context-aware AI partner for design, code, and more.",
    icon: Sparkles,
    to: "/ai",
  },
  {
    number: "03",
    name: "Omni Flow",
    description: "Automate, orchestrate, and connect your development workflow.",
    icon: Network,
    to: "/flow",
  },
];

/** The three module entry cards. Card 01 (OmniIDE) is highlighted. */
export function ModuleCards() {
  const navigate = useNavigate();

  return (
    <section className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pb-4 sm:px-6 md:grid-cols-3 lg:px-8">
      {MODULES.map((module) => {
        const Icon = module.icon;
        return (
          <button
            key={module.number}
            type="button"
            onClick={() => navigate(module.to)}
            className={cn(
              "group relative flex flex-col gap-4 rounded-3xl border p-5 text-left transition-all",
              "hover:-translate-y-0.5 hover:border-omni-border/40",
              module.featured
                ? "border-omni-border/50 bg-omni-violet/[0.08] shadow-glow"
                : "border-omni-border/20 bg-omni-panel hover:bg-omni-panel/80",
            )}
          >
            {module.featured ? (
              <span className="absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full bg-omni-violet text-white shadow-glow-sm">
                <Check className="h-3 w-3" />
              </span>
            ) : null}

            <span className="text-xs font-medium tracking-widest text-omni-muted/70">{module.number}</span>

            <div className="flex items-start gap-4">
              <span
                className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border",
                  module.featured
                    ? "border-omni-border/50 bg-omni-violet/20 text-omni-lilac"
                    : "border-omni-border/25 bg-omni-violet/10 text-omni-lilac",
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-white">{module.name}</h3>
                <p className="text-sm leading-relaxed text-omni-muted">{module.description}</p>
              </div>
            </div>
          </button>
        );
      })}
    </section>
  );
}

import { ChevronDown, ChevronRight, Code2, Columns2, FileCode2, FileText, Files, Folder, Layers, MoreHorizontal, Network, Play, Plus, Settings, ShieldCheck, Sparkles } from "lucide-react";

import { MonacoPane } from "@/components/omni/MonacoPane";
import { cn } from "@/lib/utils";

const SAMPLE_CODE = `import { useState } from "react";
import "./styles.css";

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <main className="app">
      <h1>Omni Project</h1>
      <p>Build, edit, and run in a focused, AI-native workspace.</p>
      <button onClick={() => setCount((value) => value + 1)}>
        count is {count}
      </button>
    </main>
  );
}
`;

const RAIL_ICONS = [Files, Sparkles, Network, ShieldCheck, Settings];

interface TreeRowProps {
  depth: number;
  name: string;
  kind: "file" | "dir";
  selected?: boolean;
  open?: boolean;
}

function TreeRow({ depth, name, kind, selected, open }: TreeRowProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs",
        selected ? "omni-row-active" : "text-omni-muted",
      )}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
    >
      {kind === "dir" ? (
        open ? (
          <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0 opacity-70" />
        )
      ) : (
        <span className="w-3 shrink-0" />
      )}
      {kind === "dir" ? (
        <Folder className="h-3.5 w-3.5 shrink-0 text-omni-lilac/70" />
      ) : (
        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-omni-muted/70" />
      )}
      <span className="truncate">{name}</span>
    </div>
  );
}

/**
 * Embedded, read-only preview of the OmniIDE workspace shown on the dashboard.
 * Purely presentational — the live workspace lives at `/ide`.
 */
export function IdePreview() {
  return (
    <section className="mx-auto max-w-7xl px-4 pb-4 sm:px-6 lg:px-8">
      <div className="omni-panel overflow-hidden p-2.5 sm:p-3">
        {/* Title row */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-2 py-2">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-omni-border/25 bg-omni-violet/10 text-omni-lilac">
              <Code2 className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-white">OmniIDE</span>
            <span className="hidden h-4 w-px bg-omni-border/30 sm:block" />
            <span className="hidden truncate text-xs text-omni-muted sm:block">
              Build, edit, and run in a focused, AI-native workspace.
            </span>
          </div>
          <span className="omni-chip">
            <Layers className="h-3 w-3" />
            Foundation stage
          </span>
        </div>

        {/* Body */}
        <div className="overflow-hidden rounded-2xl border border-omni-border/20 bg-omni-panel-alt">
          <div className="flex min-h-[440px]">
            {/* Icon rail */}
            <div className="hidden w-12 shrink-0 flex-col items-center gap-1 border-r border-omni-border/15 py-3 sm:flex">
              {RAIL_ICONS.map((Icon, index) => (
                <span
                  key={index}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-lg",
                    index === 0 ? "bg-omni-violet/15 text-omni-lilac" : "text-omni-muted/60",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
              ))}
            </div>

            {/* Explorer */}
            <div className="hidden w-56 shrink-0 flex-col gap-1 border-r border-omni-border/15 p-3 sm:flex">
              <div className="mb-1 flex items-center justify-between px-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-omni-muted/70">
                  Explorer
                </span>
                <Plus className="h-3.5 w-3.5 text-omni-muted/60" />
              </div>
              <TreeRow depth={0} name="omni-project" kind="dir" open />
              <TreeRow depth={1} name="src" kind="dir" open />
              <TreeRow depth={2} name="App.tsx" kind="file" selected />
              <TreeRow depth={2} name="styles.css" kind="file" />
              <TreeRow depth={1} name="docs" kind="dir" />
              <TreeRow depth={1} name="package.json" kind="file" />
            </div>

            {/* Editor */}
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-center justify-between border-b border-omni-border/15 bg-omni-panel/40 pr-2">
                <div className="flex items-center">
                  <div className="flex items-center gap-2 border-r border-omni-border/15 border-t-2 border-t-omni-violet bg-omni-panel-alt px-3 py-2">
                    <FileCode2 className="h-3.5 w-3.5 text-omni-lilac" />
                    <span className="text-xs text-omni-text">App.tsx</span>
                    <span className="rounded bg-omni-violet/20 px-1 text-[9px] font-semibold uppercase text-omni-lilac">
                      tsx
                    </span>
                    <span className="text-omni-muted/60">×</span>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2">
                    <FileText className="h-3.5 w-3.5 text-omni-muted/70" />
                    <span className="text-xs text-omni-muted">styles.css</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-omni-muted/60">
                  <Play className="h-3.5 w-3.5" />
                  <Columns2 className="h-3.5 w-3.5" />
                  <MoreHorizontal className="h-4 w-4" />
                </div>
              </div>

              <MonacoPane
                value={SAMPLE_CODE}
                language="typescript"
                readOnly
                height="392px"
                className="rounded-b-2xl"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

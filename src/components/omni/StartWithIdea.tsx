import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Rocket, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, createProjectFromIdea } from "@/lib/api";

/**
 * "Start with an idea" — scaffolds a project (and its first task plan) from a
 * natural-language prompt, then jumps straight into the IDE.
 */
export function StartWithIdea() {
  const navigate = useNavigate();
  const [idea, setIdea] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const trimmed = idea.trim();
    if (!trimmed) {
      toast.error("Describe your idea first", {
        description: "Tell OMNI DEV what you want to build before continuing.",
      });
      return;
    }
    setSubmitting(true);
    try {
      const { project } = await createProjectFromIdea({ idea: trimmed });
      toast.success("Workspace created", {
        description: `${project.name} is ready — opening the IDE.`,
      });
      navigate(`/ide/${project.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.isOffline) {
        toast.error("Local backend unreachable", {
          description: "Start it with `npm run dev:api`, then try again.",
        });
      } else {
        toast.error("Could not create the project", {
          description: err instanceof Error ? err.message : String(err),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
      <div className="omni-panel relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-omni-violet/20 blur-3xl" />
        <div className="relative flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-omni-border/30 bg-omni-violet/15 text-omni-lilac">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-white">Start with an idea</h2>
              <p className="text-sm leading-relaxed text-omni-muted">
                Describe what you want to build, and let OMNI DEV set up the foundation in your workspace.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void submit();
                }
              }}
              placeholder={'e.g. "A task management app with a clean UI, TypeScript, and local data."'}
              aria-label="Describe your idea"
              disabled={submitting}
              className="h-12 flex-1 border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text placeholder:text-omni-muted focus-visible:ring-omni-violet/60"
            />
            <Button
              onClick={() => void submit()}
              disabled={submitting}
              className="h-12 shrink-0 rounded-full bg-omni-violet px-6 text-sm font-semibold text-white shadow-glow-sm hover:bg-omni-violet/90"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
              Create
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

import { FooterStrip } from "@/components/omni/FooterStrip";
import { Hero } from "@/components/omni/Hero";
import { IdePreview } from "@/components/omni/IdePreview";
import { ModuleCards } from "@/components/omni/ModuleCards";
import { OmniHeader } from "@/components/omni/OmniHeader";
import { StartWithIdea } from "@/components/omni/StartWithIdea";

/**
 * Dashboard. The layout is always rendered — the backend is only contacted when
 * the user actually creates a project, at which point an honest error toast is
 * shown if it is unreachable.
 */
export default function Dashboard() {
  return (
    <div className="flex min-h-screen flex-col bg-omni-bg">
      <OmniHeader />
      <main className="flex-1">
        <Hero />
        <ModuleCards />
        <IdePreview />
        <StartWithIdea />
      </main>
      <FooterStrip />
    </div>
  );
}

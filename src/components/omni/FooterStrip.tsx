/** Hairline footer strip with thin rules either side of the tagline. */
export function FooterStrip() {
  return (
    <footer className="border-t border-omni-border/15">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-6 text-[11px] font-medium uppercase tracking-[0.3em] text-omni-muted sm:px-6 lg:px-8">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-omni-border/30" />
        <span className="whitespace-nowrap text-center">Local-first · Model-agnostic · Human-controlled</span>
        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-omni-border/30" />
      </div>
    </footer>
  );
}

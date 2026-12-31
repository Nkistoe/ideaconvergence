/** Hero: kicker + oversized headline with a hand-drawn violet underline swoosh. */
export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[460px] omni-radial" aria-hidden />
      <div className="relative mx-auto max-w-7xl px-4 pb-12 pt-16 text-left sm:px-6 sm:pt-24 lg:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.35em] text-omni-lilac/90">
          Every intelligence. One development experience.
        </p>
        <h1 className="mt-6 text-[38px] font-extrabold leading-[1.08] tracking-tight text-white sm:text-[52px] lg:text-[64px]">
          Make room for your{" "}
          <span className="relative inline-block whitespace-nowrap">
            next idea.
            <svg
              className="absolute -bottom-3 left-0 h-4 w-full"
              viewBox="0 0 300 16"
              preserveAspectRatio="none"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 11 C 62 3, 150 3, 296 8"
                stroke="#8b5cf6"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.9"
              />
              <path
                d="M22 13 C 92 8, 178 7, 262 11"
                stroke="#c4b5fd"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.45"
              />
            </svg>
          </span>
        </h1>
      </div>
    </section>
  );
}

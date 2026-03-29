import { useEffect, useRef, useState } from "react";

const blocks = [
  {
    title: "Branding",
    description:
      "We craft compelling brand identities that resonate with your audience and set you apart from the competition.",
  },
  {
    title: "Graphic Design",
    description:
      "From print to digital, our designs communicate your message with clarity, creativity, and impact.",
  },
  {
    title: "Website Design",
    description:
      "We build beautiful, high-performing websites that deliver seamless user experiences and drive results.",
  },
];

const BrandStrategy = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      if (!sectionRef.current) return;
      const rect = sectionRef.current.getBoundingClientRect();
      const sectionHeight = sectionRef.current.offsetHeight;
      const viewportHeight = window.innerHeight;
      const scrolled = -rect.top;
      const scrollableHeight = sectionHeight - viewportHeight;

      if (scrollableHeight <= 0) return;

      const progress = Math.max(0, Math.min(1, scrolled / scrollableHeight));
      const index = Math.min(2, Math.floor(progress * 3));
      setActiveIndex(index);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <section className="py-24 px-4">
      <div className="container mx-auto">
        {/* Strategy Header */}
        <div className="text-center mb-16">
          <h2 className="font-display text-3xl md:text-4xl font-bold mb-6 text-foreground">
            Brand Strategy & Identity
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto text-base leading-relaxed">
            At Idea Convergence, we believe a strong brand strategy is the backbone of every successful business.
            Our approach combines creative vision with strategic thinking to build brands that stand the test of time.
          </p>
        </div>
      </div>

      {/* Parallax Blocks */}
      <div ref={sectionRef} className="relative" style={{ height: "300vh" }}>
        <div className="sticky top-0 h-screen flex items-center justify-center">
          <div className="container mx-auto px-4">
            <div className="relative max-w-5xl mx-auto" style={{ minHeight: "420px" }}>
              {blocks.map((block, i) => (
                <div
                  key={block.title}
                  className="absolute inset-0 transition-all duration-700 ease-in-out"
                  style={{
                    opacity: activeIndex === i ? 1 : 0,
                    transform: `translateY(${activeIndex === i ? 0 : activeIndex > i ? -40 : 40}px) scale(${activeIndex === i ? 1 : 0.95})`,
                    zIndex: activeIndex === i ? 10 : 1,
                    pointerEvents: activeIndex === i ? "auto" : "none",
                  }}
                >
                  <div
                    className="section-dark rounded-3xl px-8 text-center text-primary-foreground flex flex-col items-center py-[150px]"
                    style={{
                      background: "transparent",
                      border: "none",
                      position: "relative",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      className="absolute inset-0 rounded-3xl pointer-events-none"
                      style={{
                        padding: "1px",
                        background:
                          "linear-gradient(to bottom, rgba(255,255,255,0.39) 0%, rgba(255,255,255,0) 100%)",
                        WebkitMask:
                          "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
                        WebkitMaskComposite: "xor",
                        maskComposite: "exclude",
                      }}
                    />
                    <h2 className="font-display text-3xl md:text-5xl font-bold text-foreground mb-4">
                      {block.title}
                    </h2>
                    <p className="text-white/70 font-body max-w-lg mx-auto text-base md:text-lg">
                      {block.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default BrandStrategy;

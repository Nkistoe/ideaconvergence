import { useEffect, useRef, useState } from "react";

const blocks = [
  {
    title: "Intelligent Design",
    description:
      "We believe in crafting experiences that are both beautiful and functional, driven by purpose and precision.",
    image: "/assets/asset-9.svg",
  },
  {
    title: "Innovative Ideas",
    description:
      "Creative solutions that push boundaries and transform your brand's vision into reality.",
    image: "/assets/asset-10.svg",
  },
  {
    title: "Bespoke Solutions",
    description:
      "Tailored strategies crafted to meet your unique business goals and challenges.",
    image: "/assets/asset-11.svg",
  },
];

const IntelligentDesign = () => {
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
    <section
      id="we-believe"
      ref={sectionRef}
      className="relative px-4"
      style={{ height: "300vh" }}
    >
      <div className="sticky top-0 h-screen py-0 flex items-center justify-center pb-0">
        <div className="container mx-auto">
          <div className="text-center mb-8 py-[20px] pb-0 pt-[30px]">
            <div className="inline-block border rounded-full px-6 py-2 mb-8 border-[#fdcd30] bg-[#fdcd30]/[0.06]">
              <span className="text-sm text-white font-body">We Believe in</span>
            </div>
          </div>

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
                <div className="section-dark rounded-3xl px-8 text-primary-foreground flex flex-col items-center pt-[150px] pb-[150px]" style={{ background: 'transparent', border: 'none', position: 'relative', overflow: 'hidden' }}>
                  <div className="absolute inset-0 rounded-3xl pointer-events-none" style={{ padding: '1px', background: 'linear-gradient(to bottom, rgba(255,255,255,0.39) 0%, rgba(255,255,255,0) 100%)', WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }} />
                  {/* Radial white glow behind headline */}
                  <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at center top, rgba(255,255,255,0.10) 0%, transparent 60%)' }} />
                  <h2 className="font-display text-3xl md:text-5xl font-bold text-foreground mb-4 relative z-10">
                    {block.title}
                  </h2>
                  <p className="text-white/70 font-body max-w-lg mx-auto text-base md:text-lg relative z-10">
                    {block.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default IntelligentDesign;

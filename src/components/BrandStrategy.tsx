import { useEffect, useRef, useState } from "react";
import { Compass, PenTool, Monitor } from "lucide-react";

const blocks = [
  {
    title: "Branding",
    description:
      "We craft compelling brand identities that resonate with your audience and set you apart from the competition.",
    icon: Compass,
    mediaFirst: false, // icon+text left, media right
  },
  {
    title: "Graphic Design",
    description:
      "From print to digital, our designs communicate your message with clarity, creativity, and impact.",
    icon: PenTool,
    mediaFirst: true, // media left, icon+text right
  },
  {
    title: "Website Design",
    description:
      "We build beautiful, high-performing websites that deliver seamless user experiences and drive results.",
    icon: Monitor,
    mediaFirst: true, // media left, icon+text right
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
          <div className="w-full max-w-7xl mx-auto px-4 md:px-8">
            <div className="relative" style={{ minHeight: "500px" }}>
              {blocks.map((block, i) => {
                const Icon = block.icon;
                const isActive = activeIndex === i;

                const textContent = (
                  <div className="flex flex-col justify-center h-full">
                    <Icon
                      size={80}
                      className="text-primary mb-6"
                      strokeWidth={1.2}
                    />
                    <h2 className="font-display text-3xl md:text-5xl font-bold text-foreground mb-4">
                      {block.title}
                    </h2>
                    <p className="text-white/70 font-body text-base md:text-lg max-w-sm">
                      {block.description}
                    </p>
                  </div>
                );

                const mediaContent = (
                  <div
                    className="w-full h-[300px] md:h-[400px] rounded-lg"
                    style={{ background: "hsl(225 30% 15%)" }}
                  />
                );

                return (
                  <div
                    key={block.title}
                    className="absolute inset-0 transition-all duration-700 ease-in-out"
                    style={{
                      opacity: isActive ? 1 : 0,
                      transform: `translateY(${isActive ? 0 : activeIndex > i ? -40 : 40}px) scale(${isActive ? 1 : 0.95})`,
                      zIndex: isActive ? 10 : 1,
                      pointerEvents: isActive ? "auto" : "none",
                    }}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-center">
                      {block.mediaFirst ? (
                        <>
                          <div className="md:col-span-8 order-2 md:order-1">
                            {mediaContent}
                          </div>
                          <div className="md:col-span-4 order-1 md:order-2">
                            {textContent}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="md:col-span-4 order-1">
                            {textContent}
                          </div>
                          <div className="md:col-span-8 order-2">
                            {mediaContent}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default BrandStrategy;

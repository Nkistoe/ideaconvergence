import { Compass, PenTool, Monitor } from "lucide-react";

const blocks = [
  {
    title: "Branding",
    description:
      "We craft compelling brand identities that resonate with your audience and set you apart from the competition.",
    icon: Compass,
    mediaFirst: false,
  },
  {
    title: "Graphic Design",
    description:
      "From print to digital, our designs communicate your message with clarity, creativity, and impact.",
    icon: PenTool,
    mediaFirst: true,
  },
  {
    title: "Website Design",
    description:
      "We build beautiful, high-performing websites that deliver seamless user experiences and drive results.",
    icon: Monitor,
    mediaFirst: false,
  },
];

const BrandStrategy = () => {
  return (
    <section className="py-24 px-4">
      <div className="container mx-auto">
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

      {/* Timeline blocks */}
      <div className="relative max-w-7xl mx-auto px-4 md:px-8">
        {/* Vertical timeline line */}
        <div className="hidden md:block absolute left-1/2 top-0 bottom-0 w-px bg-border" />

        <div className="space-y-24 md:space-y-32">
          {blocks.map((block, i) => {
            const Icon = block.icon;

            const textContent = (
              <div className="flex-col h-full flex items-start justify-center pl-[50px]">
                <Icon size={80} className="text-primary mb-6 text-center" strokeWidth={1.2} />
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
                className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-center"
              >
                {block.mediaFirst ? (
                  <>
                    <div className="md:col-span-6 order-2 md:order-1">
                      {mediaContent}
                    </div>
                    <div className="md:col-span-6 order-1 md:order-2">
                      {textContent}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="md:col-span-6 order-1">
                      {textContent}
                    </div>
                    <div className="md:col-span-6 order-2">
                      {mediaContent}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default BrandStrategy;

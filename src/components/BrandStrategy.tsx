import brandingIcon from "@/assets/branding-icon.png";
import designIcon from "@/assets/design-icon.png";

const BrandStrategy = () => {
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

        {/* Cards */}
        <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {/* Branding Card */}
          <div className="section-dark rounded-3xl p-10 flex flex-col items-start">
            <img src={brandingIcon} alt="Branding" loading="lazy" width={80} height={80} className="mb-6" />
            <h3 className="font-display text-2xl font-bold text-foreground">Branding</h3>
            <div className="mt-auto w-full h-32 bg-primary/10 rounded-2xl mt-8" />
          </div>

          {/* Graphic Design Card */}
          <div className="section-dark rounded-3xl p-10 flex flex-col items-end text-right">
            <div className="w-full h-32 bg-primary/10 rounded-2xl mb-8" />
            <img src={designIcon} alt="Graphic Design" loading="lazy" width={80} height={80} className="mb-6" />
            <h3 className="font-display text-2xl font-bold text-foreground">Graphic Design</h3>
          </div>
        </div>
      </div>
    </section>
  );
};

export default BrandStrategy;

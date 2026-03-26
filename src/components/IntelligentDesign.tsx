const IntelligentDesign = () => {
  return (
    <section className="py-24 px-4">
      <div className="container mx-auto">
        <div className="sticky top-20 z-10">
          <div className="section-dark rounded-3xl py-20 px-8 text-center text-primary-foreground bg-transparent border border-solid border-white/[0.39]">
            <div className="inline-block border rounded-full px-6 py-2 mb-8 border-[#fdcd30] bg-[#fdcd30]/[0.06]">
              <span className="text-sm text-white">We Believe in </span>
            </div>
            <h2 className="font-display text-3xl md:text-5xl font-bold text-foreground mb-12">
              Intelligent Design
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
              <div className="card-dark rounded-2xl p-8 text-left hover:border-primary/30 transition-colors">
                <h3 className="font-display text-xl md:text-2xl font-semibold text-foreground mb-3">
                  Innovative Ideas
                </h3>
                <p className="text-sm text-white/70">
                  Creative solutions that push boundaries and transform your brand's vision into reality.
                </p>
              </div>
              <div className="card-dark rounded-2xl p-8 text-left hover:border-primary/30 transition-colors">
                <h3 className="font-display text-xl md:text-2xl font-semibold text-foreground mb-3">
                  Bespoke Solutions
                </h3>
                <p className="text-sm text-white/70">
                  Tailored strategies crafted to meet your unique business goals and challenges.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default IntelligentDesign;

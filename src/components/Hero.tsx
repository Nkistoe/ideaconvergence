

const Hero = () => {
  return (
    <section className="relative min-h-screen flex flex-col items-center justify-center text-center px-4 py-[40px] pb-0 pt-0 overflow-hidden">
      {/* Yellow glow at bottom fading upward */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[1560px] h-[975px] pointer-events-none animate-hero-glow" style={{ background: 'radial-gradient(ellipse at center bottom, hsl(45 96% 53% / 0.25) 0%, hsl(45 96% 53% / 0.08) 30%, transparent 70%)', zIndex: -1 }} />
      {/* Lightbulb */}
      <div className="mb-6 animate-float">
        <img src="https://ideaconvergence.com/wp-content/uploads/2026/03/Idea-Bulb.webp" alt="Innovation lightbulb" width={180} height={180} className="drop-shadow-[0_0_40px_hsl(45,96%,53%,0.4)]" />
      </div>

      {/* Badge */}
      <div className="flex items-center gap-2 mb-6 rounded-full px-[10px] py-[10px] text-white opacity-100 shadow-none border-white border">
        <span className="bg-primary text-primary-foreground text-xs font-semibold px-4 py-1.5 rounded-full">
          Say Hello
        </span>
        <span className="text-sm text-white">to Idea Convergence</span>
      </div>

      {/* Heading */}
      <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-bold leading-tight mb-6 pt-[10px] py-0">
        Where Innovative Branding<br />
        <span className="text-gradient-gold">meet your Ideas</span>
      </h1>

      {/* Subtext */}
      <p className="max-w-lg mx-auto text-base md:text-lg mb-8 text-white pt-[10px] pb-[20px]">
        At Idea Convergence, we bring ideas to life with purpose,
        passion, and innovation, where ideas meet mastery, setting
        you apart from the competition.
      </p>

      {/* CTA */}
      <button className="bg-foreground text-background px-8 py-3 rounded-full text-sm font-semibold hover:bg-muted-foreground transition-colors">
        Explore Ideas →
      </button>
    </section>
  );
};

export default Hero;

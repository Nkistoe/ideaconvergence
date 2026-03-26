import lightbulbImg from "@/assets/lightbulb-hero.png";

const Hero = () => {
  return (
    <section className="relative min-h-screen flex flex-col items-center justify-center text-center pt-20 px-4">
      {/* Lightbulb */}
      <div className="mb-6 animate-float">
        <img src="/lovable-uploads/cbab5aa4-b19c-4b66-a92f-0a637d471e74.png" alt="Innovation lightbulb" width={180} height={180} className="drop-shadow-[0_0_40px_hsl(45,96%,53%,0.4)]" />
      </div>

      {/* Badge */}
      <div className="flex items-center gap-2 mb-6 rounded-full px-[10px] py-[10px] opacity-80 text-white border-2">
        <span className="bg-primary text-primary-foreground text-xs font-semibold px-4 py-1.5 rounded-full">
          Say Hello
        </span>
        <span className="text-muted-foreground text-sm">to Idea Convergence</span>
      </div>

      {/* Heading */}
      <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-bold leading-tight mb-6">
        Where Ideas<br />
        <span className="text-gradient-gold">Meet Innovation</span>
      </h1>

      {/* Subtext */}
      <p className="text-muted-foreground max-w-lg mx-auto text-base md:text-lg mb-8">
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

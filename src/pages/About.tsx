import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Users, Lightbulb, Target, Heart, Sparkles, ArrowRight } from "lucide-react";

const values = [
  {
    icon: Lightbulb,
    title: "Innovation First",
    description:
      "We push creative boundaries to deliver solutions that are fresh, forward-thinking, and truly original.",
  },
  {
    icon: Target,
    title: "Strategic Precision",
    description:
      "Every decision is grounded in strategy — ensuring your brand communicates with clarity and purpose.",
  },
  {
    icon: Heart,
    title: "Passion-Driven",
    description:
      "We pour genuine passion into every project, treating your brand as if it were our own.",
  },
  {
    icon: Sparkles,
    title: "Bespoke Craft",
    description:
      "No templates, no shortcuts. Every solution is custom-built to match your unique vision and goals.",
  },
];

const team = [
  { name: "Alex Morgan", role: "Creative Director" },
  { name: "Jordan Lee", role: "Brand Strategist" },
  { name: "Sam Patel", role: "Lead Designer" },
  { name: "Casey Rivera", role: "Web Developer" },
];

const About = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Hero */}
      <section className="relative flex flex-col items-center justify-center text-center px-4 pt-32 pb-20 overflow-hidden">
        {/* Subtle yellow glow */}
        <div
          className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse at center bottom, hsl(45 96% 53% / 0.12) 0%, transparent 70%)",
          }}
        />

        <div className="flex items-center gap-2 mb-6 rounded-full px-[10px] py-[10px] text-foreground border border-border">
          <span className="bg-primary text-primary-foreground text-xs font-semibold px-4 py-1.5 rounded-full">
            About Us
          </span>
          <span className="text-sm text-foreground">Our Story</span>
        </div>

        <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-bold leading-tight mb-6">
          Where Ideas Find
          <br />
          <span className="text-gradient-gold">Their Purpose</span>
        </h1>

        <p className="max-w-lg mx-auto text-base md:text-lg mb-8 text-muted-foreground">
          Idea Convergence was founded on a simple belief — that great brands
          are built at the intersection of creativity, strategy, and purpose.
        </p>
      </section>

      {/* Company Story */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-block border rounded-full px-6 py-2 mb-6 border-primary bg-primary/[0.06]">
                <span className="text-sm text-foreground font-body">Our Journey</span>
              </div>
              <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-6">
                Built on Passion,
                <br />
                Driven by Vision
              </h2>
              <p className="text-muted-foreground text-base leading-relaxed mb-4">
                From a small creative studio to a full-service branding agency,
                our journey has been defined by an unwavering commitment to
                excellence. We started with a vision: to help businesses tell
                their stories in ways that resonate and inspire.
              </p>
              <p className="text-muted-foreground text-base leading-relaxed">
                Today, we partner with brands across industries — from
                ambitious startups to established enterprises — delivering
                strategies and designs that stand the test of time.
              </p>
            </div>
            <div
              className="w-full h-[350px] rounded-3xl"
              style={{
                background: "hsl(225 30% 15%)",
                border: "1px solid hsl(225 20% 20%)",
              }}
            />
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="text-center mb-16">
            <div className="inline-block border rounded-full px-6 py-2 mb-6 border-primary bg-primary/[0.06]">
              <span className="text-sm text-foreground font-body">What We Stand For</span>
            </div>
            <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">
              Our Core Values
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto text-base leading-relaxed">
              These principles guide every project we take on and every
              relationship we build.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {values.map((value) => {
              const Icon = value.icon;
              return (
                <div
                  key={value.title}
                  className="relative rounded-3xl p-8 overflow-hidden"
                  style={{
                    background: "transparent",
                    border: "none",
                  }}
                >
                  {/* Gradient border */}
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
                  <Icon
                    size={40}
                    className="text-primary mb-4"
                    strokeWidth={1.2}
                  />
                  <h3 className="font-display text-xl font-bold text-foreground mb-2">
                    {value.title}
                  </h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {value.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="text-center mb-16">
            <div className="inline-block border rounded-full px-6 py-2 mb-6 border-primary bg-primary/[0.06]">
              <span className="text-sm text-foreground font-body">The People</span>
            </div>
            <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">
              Meet the Team
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto text-base leading-relaxed">
              A collective of creatives, strategists, and builders united by a
              shared love for great design.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
            {team.map((member) => (
              <div
                key={member.name}
                className="relative rounded-3xl overflow-hidden text-center"
                style={{ background: "transparent", border: "none" }}
              >
                {/* Gradient border */}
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
                <div
                  className="w-full h-[200px] rounded-t-3xl"
                  style={{ background: "hsl(225 30% 15%)" }}
                />
                <div className="p-6">
                  <Users size={28} className="text-primary mx-auto mb-3" strokeWidth={1.2} />
                  <h3 className="font-display text-lg font-bold text-foreground">
                    {member.name}
                  </h3>
                  <p className="text-muted-foreground text-sm mt-1">{member.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-6">
            Ready to Bring Your
            <br />
            <span className="text-gradient-gold">Ideas to Life?</span>
          </h2>
          <p className="text-muted-foreground max-w-lg mx-auto text-base leading-relaxed mb-8">
            Let's collaborate and create something extraordinary together.
          </p>
          <button className="bg-primary text-primary-foreground px-8 py-3 rounded-full text-sm font-semibold hover:bg-gold-glow transition-colors inline-flex items-center gap-2">
            Get In Touch <ArrowRight size={16} />
          </button>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default About;

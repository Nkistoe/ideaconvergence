"use client";

import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactFormDialog from "@/components/ContactFormDialog";
import { ArrowRight, Globe, Palette, PenTool } from "lucide-react";
import Link from "next/link";

const projects = [
  {
    icon: Globe,
    title: "Web Design",
    description: "Stunning, high-performing websites that convert visitors into customers.",
    to: "/portfolio/web-design",
  },
  {
    icon: Palette,
    title: "Branding",
    description: "Strategic brand identities that stand out and resonate with your audience.",
    to: "/portfolio/branding",
  },
  {
    icon: PenTool,
    title: "Graphic Design",
    description: "Visual assets crafted with precision to elevate every touchpoint.",
    to: "/portfolio/graphic-design",
  },
];

const Portfolio = () => {
  const [contactOpen, setContactOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Hero */}
      <section className="relative flex flex-col items-center justify-center text-center px-4 pt-32 pb-20 overflow-hidden">
        <div
          className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] pointer-events-none"
          style={{
            background: "radial-gradient(ellipse at center bottom, hsl(45 96% 53% / 0.12) 0%, transparent 70%)",
          }}
        />
        <div className="flex items-center gap-2 mb-6 rounded-full px-[10px] py-[10px] text-foreground border border-border">
          <span className="bg-primary text-primary-foreground text-xs font-semibold px-4 py-1.5 rounded-full">Portfolio</span>
          <span className="text-sm text-foreground">Our Work</span>
        </div>
        <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-bold leading-tight mb-6">
          Projects That
          <br />
          <span className="text-gradient-gold">Speak Volumes</span>
        </h1>
        <p className="max-w-lg mx-auto text-base md:text-lg mb-8 text-muted-foreground">
          Explore our portfolio across web design, branding, and graphic design — each project a testament to strategy and craft.
        </p>
      </section>

      {/* Project Categories */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {projects.map((project) => {
              const Icon = project.icon;
              return (
                <Link
                  key={project.title}
                  href={project.to}
                  className="group relative rounded-3xl p-8 overflow-hidden transition-all hover:scale-[1.02]"
                >
                  <div
                    className="absolute inset-0 rounded-3xl pointer-events-none"
                    style={{
                      padding: "1px",
                      background: "linear-gradient(to bottom, rgba(255,255,255,0.39) 0%, rgba(255,255,255,0) 100%)",
                      WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
                      WebkitMaskComposite: "xor",
                      maskComposite: "exclude",
                    }}
                  />
                  <Icon size={40} className="text-primary mb-4" strokeWidth={1.2} />
                  <h3 className="font-display text-xl font-bold text-foreground mb-2">{project.title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed mb-6">{project.description}</p>
                  <span className="inline-flex items-center gap-1 text-primary text-sm font-semibold group-hover:gap-2 transition-all">
                    View Projects <ArrowRight size={14} />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="px-4 py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-6">
            Have a Project in <span className="text-gradient-gold">Mind?</span>
          </h2>
          <p className="text-muted-foreground max-w-lg mx-auto text-base leading-relaxed mb-8">Let's bring your vision to life — get in touch today.</p>
          <button onClick={() => setContactOpen(true)} className="bg-primary text-primary-foreground px-8 py-3 rounded-full text-sm font-semibold hover:bg-gold-glow transition-colors inline-flex items-center gap-2">
            Get In Touch <ArrowRight size={16} />
          </button>
        </div>
      </section>

      <ContactFormDialog open={contactOpen} onOpenChange={setContactOpen} />
      <Footer />
    </div>
  );
};

export default Portfolio;

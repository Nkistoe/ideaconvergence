"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactFormDialog from "@/components/ContactFormDialog";
import { Globe, ArrowRight } from "lucide-react";
import { useState } from "react";

const caseStudies = [
  { title: "E-Commerce Reimagined", description: "A full redesign delivering 3x conversion uplift for a fashion retailer." },
  { title: "SaaS Dashboard", description: "An intuitive dashboard interface that reduced onboarding time by 60%." },
  { title: "Corporate Website", description: "A sleek corporate presence that elevated brand perception and lead generation." },
];

const WebDesign = () => {
  const [contactOpen, setContactOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Hero */}
      <section className="relative flex flex-col items-center justify-center text-center px-4 pt-32 pb-20 overflow-hidden">
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] pointer-events-none" style={{ background: "radial-gradient(ellipse at center bottom, hsl(45 96% 53% / 0.12) 0%, transparent 70%)" }} />
        <Globe size={48} className="text-primary mb-6" strokeWidth={1.2} />
        <h1 className="font-display text-4xl md:text-6xl font-bold leading-tight mb-6">
          Web Design <span className="text-gradient-gold">Projects</span>
        </h1>
        <p className="max-w-lg mx-auto text-base md:text-lg text-muted-foreground">Websites that blend aesthetics with performance — crafted to convert.</p>
      </section>

      {/* Case Studies */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {caseStudies.map((study) => (
              <div key={study.title} className="relative rounded-3xl p-8 overflow-hidden">
                <div className="absolute inset-0 rounded-3xl pointer-events-none" style={{ padding: "1px", background: "linear-gradient(to bottom, rgba(255,255,255,0.39) 0%, rgba(255,255,255,0) 100%)", WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)", WebkitMaskComposite: "xor", maskComposite: "exclude" }} />
                <div className="w-full h-[180px] rounded-2xl mb-6" style={{ background: "hsl(225 30% 15%)", border: "1px solid hsl(225 20% 20%)" }} />
                <h3 className="font-display text-lg font-bold text-foreground mb-2">{study.title}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{study.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-6">
            Ready to Build Your <span className="text-gradient-gold">Dream Website?</span>
          </h2>
          <p className="text-muted-foreground max-w-lg mx-auto text-base leading-relaxed mb-8">Let's talk about how we can bring your vision online.</p>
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

export default WebDesign;

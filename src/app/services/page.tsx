"use client";

import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactFormDialog from "@/components/ContactFormDialog";
import Link from "next/link";
import { Compass, CodeXml, PenTool, Share2, MousePointerClick, ArrowRight } from "lucide-react";

const services = [
  {
    icon: Compass,
    title: "Branding",
    description: "We craft compelling brand identities that resonate with your audience and set you apart from the competition.",
    to: "/services/branding",
  },
  {
    icon: CodeXml,
    title: "Website Design",
    description: "We build beautiful, high-performing websites that deliver seamless user experiences and drive results.",
    to: "/services/website",
  },
  {
    icon: PenTool,
    title: "Graphic Design",
    description: "From print to digital, our designs communicate your message with clarity, creativity, and impact.",
    to: "/services/graphic-design",
  },
  {
    icon: Share2,
    title: "Social Media Marketing",
    description: "Strategic social media campaigns that grow your audience, boost engagement, and build lasting brand loyalty.",
    to: "/services/social-media-marketing",
  },
  {
    icon: MousePointerClick,
    title: "Pay Per Click Advertising",
    description: "Data-driven PPC campaigns that maximise ROI, drive qualified traffic, and accelerate your business growth.",
    to: "/services/pay-per-click",
  },
];

const Services = () => {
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
          <span className="bg-primary text-primary-foreground text-xs font-semibold px-4 py-1.5 rounded-full">Services</span>
          <span className="text-sm text-foreground">What We Do</span>
        </div>
        <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-bold leading-tight mb-6">
          Solutions That
          <br />
          <span className="text-gradient-gold">Drive Growth</span>
        </h1>
        <p className="max-w-lg mx-auto text-base md:text-lg mb-8 text-muted-foreground">
          From brand strategy to digital advertising, we offer a full suite of creative services designed to elevate your business.
        </p>
      </section>

      {/* Services Grid */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((service) => {
              const Icon = service.icon;
              return (
                <Link
                  key={service.title}
                  href={service.to}
                  className="group relative rounded-3xl p-8 overflow-hidden transition-transform hover:scale-[1.02]"
                >
                  {/* Gradient border */}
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
                  <h3 className="font-display text-xl font-bold text-foreground mb-2">{service.title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed mb-4">{service.description}</p>
                  <span className="text-primary text-sm font-semibold inline-flex items-center gap-1 group-hover:gap-2 transition-all">
                    Learn More <ArrowRight size={14} />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-6">
            Ready to Elevate
            <br />
            <span className="text-gradient-gold">Your Brand?</span>
          </h2>
          <p className="text-muted-foreground max-w-lg mx-auto text-base leading-relaxed mb-8">
            Let's discuss how our services can help you achieve your goals.
          </p>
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

export default Services;

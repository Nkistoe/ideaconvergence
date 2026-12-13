"use client";

import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactFormDialog from "@/components/ContactFormDialog";
import { MousePointerClick, ArrowRight } from "lucide-react";

const PayPerClick = () => {
  const [contactOpen, setContactOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <section className="relative flex flex-col items-center justify-center text-center px-4 pt-32 pb-20 overflow-hidden">
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] pointer-events-none" style={{ background: "radial-gradient(ellipse at center bottom, hsl(45 96% 53% / 0.12) 0%, transparent 70%)" }} />
        <MousePointerClick size={64} className="text-primary mb-6" strokeWidth={1.2} />
        <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-bold leading-tight mb-6">
          <span className="text-gradient-gold">Pay Per Click</span>
        </h1>
        <p className="max-w-lg mx-auto text-base md:text-lg mb-8 text-muted-foreground">
          Data-driven PPC campaigns that maximise ROI, drive qualified traffic, and accelerate your business growth.
        </p>
      </section>

      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-block border rounded-full px-6 py-2 mb-6 border-primary bg-primary/[0.06]">
                <span className="text-sm text-foreground font-body">Performance Marketing</span>
              </div>
              <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-6">
                Advertising That<br /><span className="text-gradient-gold">Delivers</span>
              </h2>
              <p className="text-muted-foreground text-base leading-relaxed mb-4">
                Every penny of your ad spend should work hard for your business. Our PPC specialists create targeted campaigns across Google Ads, social platforms, and display networks that drive measurable results.
              </p>
              <p className="text-muted-foreground text-base leading-relaxed">
                From keyword research to ad copy, landing page optimisation to bid management, we optimise every element of your campaigns for maximum return on investment.
              </p>
            </div>
            <div className="w-full h-[350px] rounded-3xl" style={{ background: "hsl(225 30% 15%)", border: "1px solid hsl(225 20% 20%)" }} />
          </div>
        </div>
      </section>

      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {["Google Ads", "Social Ads", "Conversion Optimisation"].map((title) => (
              <div key={title} className="relative rounded-3xl p-8 overflow-hidden">
                <div className="absolute inset-0 rounded-3xl pointer-events-none" style={{ padding: "1px", background: "linear-gradient(to bottom, rgba(255,255,255,0.39) 0%, rgba(255,255,255,0) 100%)", WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)", WebkitMaskComposite: "xor", maskComposite: "exclude" }} />
                <h3 className="font-display text-xl font-bold text-foreground mb-2">{title}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">Results-focused advertising solutions that maximise your return on ad spend.</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-6">
            Ready to Maximise Your<br /><span className="text-gradient-gold">Ad Performance?</span>
          </h2>
          <p className="text-muted-foreground max-w-lg mx-auto text-base leading-relaxed mb-8">Let's create campaigns that deliver real, measurable growth.</p>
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

export default PayPerClick;

"use client";

import { useState } from "react";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import IntelligentDesign from "@/components/IntelligentDesign";
import TrustedBrands from "@/components/TrustedBrands";
import BrandStrategy from "@/components/BrandStrategy";
import IntelligentMarketing from "@/components/IntelligentMarketing";
import Testimonials from "@/components/Testimonials";
import Footer from "@/components/Footer";
import ContactFormDialog from "@/components/ContactFormDialog";
import { ArrowRight } from "lucide-react";

const Index = () => {
  const [contactOpen, setContactOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <Hero />
      <IntelligentDesign />
      <TrustedBrands />
      <BrandStrategy />
      <IntelligentMarketing />
      <Testimonials />

      <section className="px-4 py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-6">
            Ready to Get <span className="text-gradient-gold">Started?</span>
          </h2>
          <p className="text-muted-foreground max-w-lg mx-auto text-base leading-relaxed mb-8">Let's discuss how we can help grow your brand.</p>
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

export default Index;

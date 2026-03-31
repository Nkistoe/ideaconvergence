import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import IntelligentDesign from "@/components/IntelligentDesign";
import TrustedBrands from "@/components/TrustedBrands";
import BrandStrategy from "@/components/BrandStrategy";
import IntelligentMarketing from "@/components/IntelligentMarketing";
import Testimonials from "@/components/Testimonials";
import Footer from "@/components/Footer";

const Index = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="relative">
        {/* Yellow glow spanning Hero and We Believe sections */}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[1560px] h-[975px] pointer-events-none animate-hero-glow" style={{ background: 'radial-gradient(ellipse at center 40%, hsl(45 96% 53% / 0.25) 0%, hsl(45 96% 53% / 0.08) 30%, transparent 70%)', zIndex: 0 }} />
        <Hero />
        <IntelligentDesign />
      </div>
      <BrandStrategy />
      <IntelligentMarketing />
      <Testimonials />
      <Footer />
    </div>
  );
};

export default Index;

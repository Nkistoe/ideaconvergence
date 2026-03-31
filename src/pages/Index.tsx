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
      <Hero />
      <IntelligentDesign />
      <TrustedBrands />
      <BrandStrategy />
      <IntelligentMarketing />
      <Testimonials />
      <Footer />
    </div>
  );
};

export default Index;

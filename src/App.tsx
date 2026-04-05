import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import About from "./pages/About.tsx";
import Services from "./pages/Services.tsx";
import Branding from "./pages/services/Branding.tsx";
import Website from "./pages/services/Website.tsx";
import GraphicDesign from "./pages/services/GraphicDesign.tsx";
import SocialMediaMarketing from "./pages/services/SocialMediaMarketing.tsx";
import PayPerClick from "./pages/services/PayPerClick.tsx";
import NotFound from "./pages/NotFound.tsx";
import Portfolio from "./pages/Portfolio.tsx";
import WebDesignPortfolio from "./pages/portfolio/WebDesign.tsx";
import BrandingPortfolio from "./pages/portfolio/BrandingPortfolio.tsx";
import GraphicDesignPortfolio from "./pages/portfolio/GraphicDesignPortfolio.tsx";
import Contact from "./pages/Contact.tsx";
import Blog from "./pages/Blog.tsx";
import BlogArticle from "./pages/blog/BlogArticle.tsx";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/about" element={<About />} />
          <Route path="/services" element={<Services />} />
          <Route path="/services/branding" element={<Branding />} />
          <Route path="/services/website" element={<Website />} />
          <Route path="/services/graphic-design" element={<GraphicDesign />} />
          <Route path="/services/social-media-marketing" element={<SocialMediaMarketing />} />
          <Route path="/services/pay-per-click" element={<PayPerClick />} />
          <Route path="/portfolio" element={<Portfolio />} />
          <Route path="/portfolio/web-design" element={<WebDesignPortfolio />} />
          <Route path="/portfolio/branding" element={<BrandingPortfolio />} />
          <Route path="/portfolio/graphic-design" element={<GraphicDesignPortfolio />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/:slug" element={<BlogArticle />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

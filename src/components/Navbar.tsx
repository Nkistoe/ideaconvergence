import { Menu, X } from "lucide-react";
import { useState } from "react";

const navLinks = ["Home", "Pages", "Services", "Projects", "Blog", "Extras"];

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b border-border">
      <div className="container mx-auto flex items-center justify-between py-4 px-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-sm">IC</span>
          </div>
          <span className="font-display text-lg text-foreground">
            Idea<span className="text-primary">Convergence</span>
          </span>
        </div>

        {/* Desktop Nav */}
        <div className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            <a
              key={link}
              href="#"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              {link}
            </a>
          ))}
        </div>

        <button className="hidden md:block bg-primary text-primary-foreground px-6 py-2.5 rounded-full text-sm font-semibold hover:bg-gold-glow transition-colors">
          Get In Touch
        </button>

        {/* Mobile toggle */}
        <button
          className="md:hidden text-foreground"
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          {mobileOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden bg-card border-t border-border px-4 py-6 space-y-4">
          {navLinks.map((link) => (
            <a key={link} href="#" className="block text-muted-foreground hover:text-foreground">
              {link}
            </a>
          ))}
          <button className="w-full bg-primary text-primary-foreground py-2.5 rounded-full text-sm font-semibold">
            Get In Touch
          </button>
        </div>
      )}
    </nav>
  );
};

export default Navbar;

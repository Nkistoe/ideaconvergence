import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

const navLinks = [
  { label: "Home", to: "/" },
  { label: "About", to: "/about" },
  { label: "Services", to: "#" },
  { label: "Projects", to: "#" },
  { label: "Blog", to: "#" },
  { label: "Contact", to: "#" },
];

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b border-border">
      <div className="container mx-auto flex items-center justify-between py-4 px-4">
        <div className="flex items-center gap-2">
          <img src="https://ideaconvergence.com/wp-content/uploads/2023/04/idea-convergence-white.svg" alt="Idea Convergence" className="h-8" />
        </div>

        {/* Desktop Nav */}
        <div className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              {link.label}
            </Link>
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
            <Link key={link.label} to={link.to} className="block text-muted-foreground hover:text-foreground" onClick={() => setMobileOpen(false)}>
              {link.label}
            </Link>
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

const footerLinks = {
  column1: ["Home", "About", "Services ↓", "Blog", "Portfolio", "Contact us"],
  column2: ["Privacy Policy", "Resources", "Terms", "FAQs"],
};

const Footer = () => {
  return (
    <footer className="section-dark py-16 px-4 mt-12">
      <div className="container mx-auto">
        <div className="grid md:grid-cols-3 gap-12">
          {/* Logo */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <span className="text-primary-foreground font-bold text-sm">IC</span>
              </div>
              <span className="font-display text-lg text-foreground">
                Idea<span className="text-primary">Convergence</span>
              </span>
            </div>
          </div>

          {/* Links */}
          <div className="grid grid-cols-2 gap-8">
            <ul className="space-y-3">
              {footerLinks.column1.map((link) => (
                <li key={link}>
                  <a href="#" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                    {link}
                  </a>
                </li>
              ))}
            </ul>
            <ul className="space-y-3">
              {footerLinks.column2.map((link) => (
                <li key={link}>
                  <a href="#" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                    {link}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

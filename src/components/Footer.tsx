import SubscribeForm from "@/components/SubscribeForm";

const footerLinks = {
  column1: ["Home", "About", "Services ↓", "Blog", "Portfolio", "Contact us"],
  column2: ["Privacy Policy", "Resources", "Terms", "FAQs"],
};

const Footer = () => {
  return (
    <footer className="section-dark py-16 px-4 mt-12">
      <div className="container mx-auto">
        {/* Subscribe */}
        <div className="mb-12">
          <SubscribeForm />
        </div>

        <div className="grid md:grid-cols-3 gap-12">
          {/* Logo */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <img src="https://ideaconvergence.com/wp-content/uploads/2023/04/idea-convergence-white.svg" alt="Idea Convergence" className="h-8" />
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

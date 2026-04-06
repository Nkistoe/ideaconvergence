import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactFormDialog from "@/components/ContactFormDialog";
import { ArrowRight, Calendar, Clock } from "lucide-react";
import { Link } from "react-router-dom";

export const blogPosts = [
  {
    slug: "power-of-brand-identity",
    title: "The Power of Brand Identity in a Crowded Market",
    excerpt: "Discover why a strong brand identity is your most valuable asset and how it sets you apart from competitors.",
    category: "Branding",
    date: "2026-03-28",
    readTime: "5 min read",
  },
  {
    slug: "web-design-trends-2026",
    title: "Web Design Trends Shaping 2026",
    excerpt: "From immersive 3D experiences to AI-driven personalisation — explore the trends defining modern web design.",
    category: "Web Design",
    date: "2026-03-15",
    readTime: "7 min read",
  },
  {
    slug: "social-media-strategy-guide",
    title: "Building a Social Media Strategy That Converts",
    excerpt: "Learn how to craft a data-driven social media strategy that turns followers into loyal customers.",
    category: "Marketing",
    date: "2026-03-01",
    readTime: "6 min read",
  },
  {
    slug: "graphic-design-business-growth",
    title: "How Graphic Design Fuels Business Growth",
    excerpt: "Great design isn't just aesthetic — it's a growth engine. See how visual communication drives real results.",
    category: "Design",
    date: "2026-02-18",
    readTime: "4 min read",
  },
  {
    slug: "ppc-advertising-roi",
    title: "Maximising ROI With Pay-Per-Click Advertising",
    excerpt: "A practical guide to getting the most out of your PPC budget with smarter targeting and creative.",
    category: "Marketing",
    date: "2026-02-05",
    readTime: "8 min read",
  },
  {
    slug: "importance-of-ux-design",
    title: "Why UX Design Is Non-Negotiable in 2026",
    excerpt: "User experience can make or break your digital presence. Here's why investing in UX pays dividends.",
    category: "Web Design",
    date: "2026-01-20",
    readTime: "5 min read",
  },
];

const Blog = () => {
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
          <span className="bg-primary text-primary-foreground text-xs font-semibold px-4 py-1.5 rounded-full">Blog</span>
          <span className="text-sm text-foreground">Insights & Ideas</span>
        </div>
        <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-bold leading-tight mb-6">
          Thoughts That<br /><span className="text-gradient-gold">Inspire Action</span>
        </h1>
        <p className="max-w-lg mx-auto text-base md:text-lg mb-8 text-muted-foreground">
          Insights on branding, design, marketing, and everything in between — straight from our team.
        </p>
      </section>

      {/* Blog Grid */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {blogPosts.map((post) => (
              <Link
                key={post.slug}
                to={`/blog/${post.slug}`}
                className="group relative rounded-3xl overflow-hidden transition-all hover:scale-[1.02]"
              >
                <div className="absolute inset-0 rounded-3xl pointer-events-none" style={{ padding: "1px", background: "linear-gradient(to bottom, rgba(255,255,255,0.39) 0%, rgba(255,255,255,0) 100%)", WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)", WebkitMaskComposite: "xor", maskComposite: "exclude" }} />
                <div className="w-full h-[180px]" style={{ background: "hsl(225 30% 15%)" }} />
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-3">
                    <span className="text-xs font-semibold text-primary bg-primary/10 px-3 py-1 rounded-full">{post.category}</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-foreground mb-2 group-hover:text-primary transition-colors">{post.title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed mb-4">{post.excerpt}</p>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><Calendar size={12} /> {new Date(post.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                    <span className="inline-flex items-center gap-1"><Clock size={12} /> {post.readTime}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-6">
            Have a Project in<br /><span className="text-gradient-gold">Mind?</span>
          </h2>
          <p className="text-muted-foreground max-w-lg mx-auto text-base leading-relaxed mb-8">
            Let's discuss how we can help bring your vision to life.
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

export default Blog;

import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactFormDialog from "@/components/ContactFormDialog";
import SubscribeForm from "@/components/SubscribeForm";
import { ArrowLeft, Calendar, Clock, ArrowRight } from "lucide-react";
import { Link, useParams, Navigate } from "react-router-dom";
import { blogPosts } from "@/pages/Blog";

const articleContent: Record<string, string[]> = {
  "power-of-brand-identity": [
    "In today's hyper-competitive landscape, a strong brand identity isn't a luxury — it's a necessity. Your brand is the first impression, the lasting memory, and the emotional connection that keeps customers coming back.",
    "Brand identity goes far beyond a logo or colour palette. It encompasses your tone of voice, visual language, values, and the experience you deliver at every touchpoint. When these elements align, they create something powerful: recognition and trust.",
    "Consider the brands you admire most. Chances are, they have a crystal-clear identity that feels consistent whether you encounter them on social media, their website, or in person. This consistency doesn't happen by accident — it's the result of strategic, intentional design.",
    "At Idea Convergence, we believe that every business has a unique story. Our branding process starts with understanding your audience, your market position, and your aspirations. From there, we craft identities that don't just look good — they work hard for your business.",
    "The ROI of strong branding is well-documented: increased customer loyalty, premium pricing power, and a competitive moat that's difficult to replicate. If you're ready to invest in your brand's future, the time to start is now.",
  ],
  "web-design-trends-2026": [
    "The web design landscape is evolving at breakneck speed. As we move through 2026, several trends are reshaping how brands connect with their audiences online.",
    "Immersive 3D experiences are no longer reserved for gaming. Brands across industries are leveraging WebGL and Three.js to create interactive product showcases, virtual tours, and storytelling experiences that captivate visitors.",
    "AI-driven personalisation is changing the game. Websites now adapt in real-time to user behaviour, serving tailored content, layouts, and recommendations that feel uniquely personal.",
    "Micro-interactions and motion design continue to elevate user experience. Thoughtful animations guide users through interfaces, provide feedback, and add personality to digital products.",
    "Dark mode has evolved from a trend to a standard. Modern design systems are built with both light and dark variants from the ground up, ensuring accessibility and user preference are always respected.",
    "At Idea Convergence, we stay ahead of these trends while keeping usability and performance at the core of every project. Beautiful design means nothing if it doesn't convert.",
  ],
  "social-media-strategy-guide": [
    "Social media is one of the most powerful tools in your marketing arsenal — but only if you use it strategically. Posting without a plan is like shouting into the void.",
    "A strong social media strategy starts with clear objectives. Are you building awareness, driving traffic, generating leads, or nurturing community? Your goals shape every decision, from platform selection to content format.",
    "Understanding your audience is non-negotiable. Dive deep into demographics, psychographics, and behaviour patterns. What content do they engage with? When are they most active? What problems can you help them solve?",
    "Content pillars provide structure without stifling creativity. Define 3-5 core themes that align with your brand and resonate with your audience. This framework ensures consistency while allowing room for experimentation.",
    "Measurement is where strategy becomes science. Track the metrics that matter — not vanity metrics like follower count, but engagement rate, click-through rate, and conversion data that tie directly to business outcomes.",
  ],
  "graphic-design-business-growth": [
    "Great graphic design is one of the most underrated growth drivers in business. It's not just about making things look pretty — it's about communicating effectively and creating lasting impressions.",
    "First impressions are formed in milliseconds, and visual design is the primary driver. Whether it's a business card, a social media post, or a product package, the quality of your design signals the quality of your brand.",
    "Consistent visual communication builds recognition. When your audience encounters your materials across different channels, cohesive design creates a sense of familiarity and trust that compounds over time.",
    "Design thinking extends beyond aesthetics into problem-solving. The best designers understand business objectives and create solutions that serve both the brand and the user.",
    "Investing in professional graphic design isn't an expense — it's an investment with measurable returns in brand perception, customer engagement, and ultimately, revenue growth.",
  ],
  "ppc-advertising-roi": [
    "Pay-per-click advertising offers one of the most measurable and controllable marketing channels available. But maximising ROI requires more than just setting up campaigns and hoping for the best.",
    "The foundation of successful PPC is thorough keyword research. Understanding search intent, competition levels, and cost-per-click data helps you allocate budget where it'll generate the highest returns.",
    "Ad creative matters more than most advertisers realise. Compelling headlines, clear value propositions, and strong calls-to-action can dramatically improve click-through rates and quality scores.",
    "Landing page optimisation is where many PPC campaigns fall short. Sending traffic to generic pages wastes budget. Purpose-built landing pages aligned with ad messaging consistently outperform.",
    "Continuous testing and optimisation separate good campaigns from great ones. A/B test everything — from ad copy and targeting to bidding strategies and landing page elements.",
    "At Idea Convergence, we manage PPC campaigns with a data-first approach, ensuring every pound of your budget works as hard as possible.",
  ],
  "importance-of-ux-design": [
    "User experience design has moved from a nice-to-have to a critical business requirement. In 2026, users expect seamless, intuitive digital experiences — and they won't settle for less.",
    "Good UX design starts with empathy. Understanding your users' needs, frustrations, and goals through research and testing ensures that design decisions are grounded in reality, not assumptions.",
    "The business case for UX is compelling. Studies consistently show that every dollar invested in UX returns between $2 and $100. Reduced support costs, increased conversion rates, and improved customer satisfaction all contribute to the bottom line.",
    "Accessibility is an integral part of UX design, not an afterthought. Designing for diverse abilities and contexts ensures your product reaches the widest possible audience while meeting legal requirements.",
    "At Idea Convergence, UX is embedded in our design process from day one. We believe that beautiful design and excellent usability aren't competing priorities — they're complementary forces that create exceptional digital products.",
  ],
};

const BlogArticle = () => {
  const { slug } = useParams<{ slug: string }>();
  const [contactOpen, setContactOpen] = useState(false);
  const post = blogPosts.find((p) => p.slug === slug);

  if (!post) return <Navigate to="/blog" replace />;

  const paragraphs = articleContent[post.slug] || [];
  const currentIndex = blogPosts.findIndex((p) => p.slug === slug);
  const nextPost = blogPosts[(currentIndex + 1) % blogPosts.length];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Hero */}
      <section className="relative flex flex-col items-center justify-center text-center px-4 pt-32 pb-16 overflow-hidden">
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] pointer-events-none" style={{ background: "radial-gradient(ellipse at center bottom, hsl(45 96% 53% / 0.12) 0%, transparent 70%)" }} />
        <Link to="/blog" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8">
          <ArrowLeft size={14} /> Back to Blog
        </Link>
        <div className="flex items-center gap-3 mb-6">
          <span className="text-xs font-semibold text-primary bg-primary/10 px-3 py-1 rounded-full">{post.category}</span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Calendar size={12} /> {new Date(post.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Clock size={12} /> {post.readTime}</span>
        </div>
        <h1 className="font-display text-3xl md:text-5xl lg:text-6xl font-bold leading-tight mb-6 max-w-4xl">{post.title}</h1>
        <p className="max-w-lg mx-auto text-base md:text-lg text-muted-foreground">{post.excerpt}</p>
      </section>

      {/* Article Body */}
      <section className="px-4 pb-24">
        <div className="container mx-auto max-w-3xl">
          <div className="w-full h-[300px] md:h-[400px] rounded-3xl mb-12" style={{ background: "hsl(225 30% 15%)", border: "1px solid hsl(225 20% 20%)" }} />
          <article className="space-y-6">
            {paragraphs.map((paragraph, index) => (
              <p key={index} className="text-muted-foreground text-base md:text-lg leading-relaxed">{paragraph}</p>
            ))}
          </article>

          {/* Subscribe Form */}
          <div className="mt-16">
            <SubscribeForm />
          </div>

          {/* CTA */}
          <div className="mt-16 text-center">
            <h3 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-4">
              Like What You See?
            </h3>
            <p className="text-muted-foreground text-sm mb-6">Let's work together on your next project.</p>
            <button onClick={() => setContactOpen(true)} className="bg-primary text-primary-foreground px-8 py-3 rounded-full text-sm font-semibold hover:bg-gold-glow transition-colors inline-flex items-center gap-2">
              Get In Touch <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {/* Next Article */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <p className="text-muted-foreground text-sm mb-4">Next Article</p>
          <Link to={`/blog/${nextPost.slug}`} className="font-display text-2xl md:text-3xl font-bold text-foreground hover:text-primary transition-colors inline-flex items-center gap-3">
            {nextPost.title} <ArrowRight size={20} />
          </Link>
        </div>
      </section>

      <ContactFormDialog open={contactOpen} onOpenChange={setContactOpen} />
      <Footer />
    </div>
  );
};

export default BlogArticle;

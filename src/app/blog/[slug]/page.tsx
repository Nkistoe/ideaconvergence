"use client";

import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactFormDialog from "@/components/ContactFormDialog";
import SubscribeForm from "@/components/SubscribeForm";
import { ArrowLeft, Calendar, Clock, ArrowRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { articleContent, blogPosts } from "@/data/blog";

const BlogArticle = ({ params }: { params: { slug: string } }) => {
  const slug = params.slug;
  const [contactOpen, setContactOpen] = useState(false);
  const post = blogPosts.find((p) => p.slug === slug);

  if (!post) return notFound();

  const paragraphs = articleContent[post.slug] || [];
  const currentIndex = blogPosts.findIndex((p) => p.slug === slug);
  const nextPost = blogPosts[(currentIndex + 1) % blogPosts.length];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Hero */}
      <section className="relative flex flex-col items-center justify-center text-center px-4 pt-32 pb-16 overflow-hidden">
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] pointer-events-none" style={{ background: "radial-gradient(ellipse at center bottom, hsl(45 96% 53% / 0.12) 0%, transparent 70%)" }} />
        <Link href="/blog" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8">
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
          <Link href={`/blog/${nextPost.slug}`} className="font-display text-2xl md:text-3xl font-bold text-foreground hover:text-primary transition-colors inline-flex items-center gap-3">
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

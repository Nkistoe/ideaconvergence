"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Mail, Phone, MapPin } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

const Contact = () => {
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: "",
    surname: "",
    businessName: "",
    role: "",
    email: "",
    phone: "",
    message: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast({ title: "Message Sent", description: "Thank you! We'll be in touch shortly." });
    setForm({ name: "", surname: "", businessName: "", role: "", email: "", phone: "", message: "" });
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Hero */}
      <section className="relative flex flex-col items-center justify-center text-center px-4 pt-32 pb-20 overflow-hidden">
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] pointer-events-none" style={{ background: "radial-gradient(ellipse at center bottom, hsl(45 96% 53% / 0.12) 0%, transparent 70%)" }} />
        <div className="flex items-center gap-2 mb-6 rounded-full px-[10px] py-[10px] text-foreground border border-border">
          <span className="bg-primary text-primary-foreground text-xs font-semibold px-4 py-1.5 rounded-full">Contact</span>
          <span className="text-sm text-foreground">Get In Touch</span>
        </div>
        <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-bold leading-tight mb-6">
          Let's Start a
          <br />
          <span className="text-gradient-gold">Conversation</span>
        </h1>
        <p className="max-w-lg mx-auto text-base md:text-lg mb-8 text-muted-foreground">
          Have a project in mind? We'd love to hear from you. Fill in the form below and our team will get back to you promptly.
        </p>
      </section>

      {/* Contact Content */}
      <section className="px-4 py-24">
        <div className="container mx-auto max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-12">
            {/* Info */}
            <div className="md:col-span-2 space-y-8">
              <div>
                <div className="inline-block border rounded-full px-6 py-2 mb-6 border-primary bg-primary/[0.06]">
                  <span className="text-sm text-foreground font-body">Reach Out</span>
                </div>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-4">Contact Information</h2>
                <p className="text-muted-foreground text-sm leading-relaxed">We're here to help bring your ideas to life. Reach out through any of the channels below.</p>
              </div>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Mail size={20} className="text-primary mt-0.5" />
                  <div>
                    <p className="text-foreground text-sm font-semibold">Email</p>
                    <p className="text-muted-foreground text-sm">hello@ideaconvergence.com</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone size={20} className="text-primary mt-0.5" />
                  <div>
                    <p className="text-foreground text-sm font-semibold">Phone</p>
                    <p className="text-muted-foreground text-sm">+27 69 666 2441</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin size={20} className="text-primary mt-0.5" />
                  <div>
                    <p className="text-foreground text-sm font-semibold">Location</p>
                    <p className="text-muted-foreground text-sm">Rivonia, Sandton</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Form */}
            <div className="md:col-span-3 relative rounded-3xl p-8 overflow-hidden">
              <div className="absolute inset-0 rounded-3xl pointer-events-none" style={{ padding: "1px", background: "linear-gradient(to bottom, rgba(255,255,255,0.39) 0%, rgba(255,255,255,0) 100%)", WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)", WebkitMaskComposite: "xor", maskComposite: "exclude" }} />
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Name *</Label>
                    <Input id="name" name="name" value={form.name} onChange={handleChange} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="surname">Surname *</Label>
                    <Input id="surname" name="surname" value={form.surname} onChange={handleChange} required />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="businessName">Business Name *</Label>
                  <Input id="businessName" name="businessName" value={form.businessName} onChange={handleChange} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="role">Role in Business *</Label>
                  <Input id="role" name="role" value={form.role} onChange={handleChange} required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email *</Label>
                    <Input id="email" name="email" type="email" value={form.email} onChange={handleChange} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone Number *</Label>
                    <Input id="phone" name="phone" type="tel" value={form.phone} onChange={handleChange} required />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="message">Message</Label>
                  <Textarea id="message" name="message" value={form.message} onChange={handleChange} rows={4} />
                </div>
                <Button type="submit" className="w-full rounded-full">Send Message</Button>
              </form>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Contact;

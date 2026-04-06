import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Mail } from "lucide-react";

const SubscribeForm = () => {
  const { toast } = useToast();
  const [email, setEmail] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast({
      title: "Subscribed!",
      description: "You'll receive our latest insights straight to your inbox.",
    });
    setEmail("");
  };

  return (
    <div className="relative rounded-3xl p-8 overflow-hidden">
      <div
        className="absolute inset-0 rounded-3xl pointer-events-none"
        style={{
          padding: "1px",
          background: "linear-gradient(to bottom, rgba(255,255,255,0.39) 0%, rgba(255,255,255,0) 100%)",
          WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
        }}
      />
      <div className="flex items-center gap-2 mb-3">
        <Mail size={20} className="text-primary" strokeWidth={1.5} />
        <h3 className="font-display text-lg font-bold text-foreground">Stay in the Loop</h3>
      </div>
      <p className="text-muted-foreground text-sm mb-4">
        Subscribe to get the latest insights on branding, design, and marketing delivered to your inbox.
      </p>
      <form onSubmit={handleSubmit} className="flex gap-3">
        <Input
          type="email"
          placeholder="Your email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="flex-1"
        />
        <Button type="submit" className="rounded-full px-6">
          Subscribe
        </Button>
      </form>
    </div>
  );
};

export default SubscribeForm;

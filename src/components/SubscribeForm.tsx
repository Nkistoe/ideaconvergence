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
    <div className="rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-2">
        <Mail size={16} className="text-primary" strokeWidth={1.5} />
        <h3 className="font-display text-sm font-bold text-foreground">Stay in the Loop</h3>
      </div>
      <p className="text-muted-foreground text-xs mb-3">
        Get the latest insights on branding, design, and marketing.
      </p>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <Input
          type="email"
          placeholder="Your email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="flex-1 h-9 text-sm"
        />
        <Button type="submit" className="rounded-full px-5 h-9 text-xs">
          Subscribe
        </Button>
      </form>
    </div>
  );
};

export default SubscribeForm;

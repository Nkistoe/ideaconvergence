import { Star } from "lucide-react";

const Testimonials = () => {
  return (
    <section className="py-24 px-4">
      <div className="container mx-auto text-center">
        <h2 className="font-display text-3xl md:text-4xl font-bold mb-4 text-foreground">Our Clients</h2>
        <p className="text-muted-foreground max-w-md mx-auto mb-16">
          Hear firsthand how our solutions have boosted the images of certain brands
        </p>

        {/* Testimonial Card */}
        <div className="card-dark max-w-2xl mx-auto p-8 flex flex-col md:flex-row items-center gap-8 text-left">
          <div className="w-24 h-24 rounded-2xl bg-primary/20 flex-shrink-0 overflow-hidden border-2 border-primary/30">
            <div className="w-full h-full bg-gradient-to-br from-primary/40 to-primary/10" />
          </div>
          <div>
            <p className="text-foreground mb-4 leading-relaxed">
              Hear firsthand how our solutions have boosted the images of certain brands
            </p>
            <p className="text-foreground font-semibold">John Doe</p>
            <p className="text-primary text-sm">user@ideaconvergence.com</p>
            <div className="flex gap-1 mt-2">
              {[...Array(5)].map((_, i) => (
                <Star key={i} size={14} className="fill-primary text-primary" />
              ))}
            </div>
          </div>
        </div>

        {/* Dot indicators */}
        <div className="flex justify-center gap-2 mt-8">
          <div className="w-2 h-2 rounded-full bg-primary" />
          <div className="w-2 h-2 rounded-full bg-border" />
          <div className="w-2 h-2 rounded-full bg-border" />
        </div>
      </div>
    </section>
  );
};

export default Testimonials;

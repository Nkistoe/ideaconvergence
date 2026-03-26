const features = Array(9).fill({
  title: "User Friendly Dashboard",
  description: "Modern user-friendly dashboards and applications offer a simple yet elegant interface.",
});

const IntelligentMarketing = () => {
  return (
    <section className="py-24 px-4">
      <div className="container mx-auto">
        <h2 className="font-display text-3xl md:text-5xl font-bold mb-4 text-foreground">
          Intelligent<br />Marketing
        </h2>
        <div className="w-16 h-1 bg-primary mb-16" />

        <div className="grid md:grid-cols-3 gap-8">
          {features.map((feature, i) => (
            <div key={i} className="space-y-3">
              <h4 className="text-foreground font-semibold text-lg">{feature.title}</h4>
              <p className="text-muted-foreground text-sm leading-relaxed">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default IntelligentMarketing;

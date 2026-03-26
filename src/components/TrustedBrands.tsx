const brands = [
  "Vutomi", "UOO", "光河商务", "Ramco",
  "Guarde", "dubas", "italin", "Sputio",
];

const TrustedBrands = () => {
  return (
    <section className="py-16 px-4">
      <div className="container mx-auto text-center">
        <h3 className="font-display text-2xl md:text-3xl font-semibold mb-12 text-foreground">
          Trusted By Growing Brands
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 max-w-3xl mx-auto">
          {brands.map((brand) => (
            <div
              key={brand}
              className="card-dark flex items-center justify-center py-5 px-6 hover:border-primary/30 transition-colors"
            >
              <span className="text-muted-foreground font-semibold text-lg">{brand}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default TrustedBrands;

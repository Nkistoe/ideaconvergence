const brands = [
  { name: "Vutomi", logo: "/placeholder.svg" },
  { name: "UOO", logo: "/placeholder.svg" },
  { name: "光河商务", logo: "/placeholder.svg" },
  { name: "Ramco", logo: "/placeholder.svg" },
  { name: "Guarde", logo: "/placeholder.svg" },
  { name: "dubas", logo: "/placeholder.svg" },
  { name: "italin", logo: "/placeholder.svg" },
  { name: "Sputio", logo: "/placeholder.svg" },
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
              key={brand.name}
              className="card-dark flex items-center justify-center py-5 px-6 hover:border-primary/30 transition-colors"
            >
              <img
                src={brand.logo}
                alt={brand.name}
                className="h-8 w-auto object-contain opacity-70 hover:opacity-100 transition-opacity"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default TrustedBrands;

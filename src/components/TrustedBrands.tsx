const brands = [
  { name: "Brand 1", logo: "/assets/brand-1.svg" },
  { name: "Brand 2", logo: "/assets/brand-2.svg" },
  { name: "Brand 3", logo: "/assets/brand-3.svg" },
  { name: "Brand 4", logo: "/assets/brand-4.svg" },
  { name: "Brand 5", logo: "/assets/brand-5.svg" },
  { name: "Brand 6", logo: "/assets/brand-6.svg" },
  { name: "Brand 7", logo: "/assets/brand-7.svg" },
  { name: "Brand 8", logo: "/assets/brand-8.svg" },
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

import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Idea Convergence",
  description:
    "Idea Convergence is a Johannesburg-based branding agency helping South African SMEs build memorable brands through strategic design, creative websites, and purpose-driven marketing.",
  openGraph: {
    type: "website",
    title: "Idea Convergence",
    description:
      "Idea Convergence is a Johannesburg-based branding agency helping South African SMEs build memorable brands through strategic design, creative websites, and purpose-driven marketing.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Idea Convergence",
    description:
      "Idea Convergence is a Johannesburg-based branding agency helping South African SMEs build memorable brands through strategic design, creative websites, and purpose-driven marketing.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

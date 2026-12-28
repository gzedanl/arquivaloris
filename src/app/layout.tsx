import type { Metadata } from "next";
import { Inter, Fraunces } from "next/font/google";
import { URL_CANONICA } from "@/lib/sitio";
import "./globals.css";

const sans = Inter({ variable: "--font-sans-app", subsets: ["latin"] });
const serif = Fraunces({ variable: "--font-serif-app", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(URL_CANONICA),
  title: "Arquivaloris · Diagnóstico en línea",
  description: "Mide en 7 minutos qué tan financiable y qué tan operable es tu empresa.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${sans.variable} ${serif.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

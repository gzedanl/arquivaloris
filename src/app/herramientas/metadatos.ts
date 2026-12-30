import type { Metadata } from "next";

/**
 * Título, descripción, dirección canónica e imagen para compartir de cada página de herramientas gratuitas.
 * El noindex mientras estén cerradas lo pone layout.tsx; este objeto no toca robots.
 */
export function metadatosHerramienta(ruta: string, titulo: string, descripcion: string): Metadata {
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: ruta },
    openGraph: {
      type: "website",
      locale: "es_CL",
      siteName: "ARQUIVALORIS",
      url: ruta,
      title: titulo,
      description: descripcion,
      images: [{ url: "/landing/img/og-arquivaloris.png", width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image" },
  };
}

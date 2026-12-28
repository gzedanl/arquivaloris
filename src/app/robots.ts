import type { MetadataRoute } from "next";
import { URL_CANONICA } from "@/lib/sitio";

/**
 * Buscadores y asistentes de IA (ChatGPT, Perplexity, Claude, Gemini) pueden leer todo el sitio público.
 * Las áreas privadas se excluyen con noindex, no aquí (ver AREAS_SIN_INDEXAR en src/lib/sitio.ts).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/api/herramientas"], disallow: "/api/" },
    sitemap: `${URL_CANONICA}/sitemap.xml`,
  };
}

import type { MetadataRoute } from "next";
import { herramientasAbiertas } from "@/lib/gratis/datos";
import { URL_CANONICA } from "@/lib/sitio";

/** Páginas públicas para buscadores. Las herramientas gratuitas entran solas cuando se abren al público. */
export default function sitemap(): MetadataRoute.Sitemap {
  const rutas = ["/", "/diagnostico/inicio"];
  if (herramientasAbiertas()) rutas.push("/herramientas", "/herramientas/mapa", "/herramientas/solvencia", "/herramientas/capital");
  return rutas.map((ruta) => ({ url: `${URL_CANONICA}${ruta}` }));
}

import type { MetadataRoute } from "next";
import type { NextRequest } from "next/server";
import { MARCA } from "@/lib/marca";
import { permiteInstalar } from "@/lib/sitio";

/** Manifiesto de la app instalable del ERP. Solo responde en el dominio definitivo (ver permiteInstalar). */
export async function GET(req: NextRequest) {
  if (!permiteInstalar(req.headers.get("host") ?? "")) return new Response(null, { status: 404 });
  const manifiesto: MetadataRoute.Manifest = {
    id: "/erp",
    name: "Arquivaloris ERP",
    short_name: "Arquivaloris",
    description: "Operación interna de Arquivaloris.",
    lang: "es-CL",
    start_url: "/erp",
    // Todo el dominio: el ingreso (/panel/ingresar), las salas y los tableros se abren dentro de la app.
    scope: "/",
    display: "standalone",
    background_color: MARCA.fondo,
    theme_color: MARCA.tinta,
    icons: [
      { src: "/app/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app/icono-adaptable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return Response.json(manifiesto, { headers: { "Content-Type": "application/manifest+json" } });
}

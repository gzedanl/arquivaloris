import type { NextConfig } from "next";
import { AREAS_SIN_INDEXAR, HOST_SITIO } from "./src/lib/sitio";

/** Dominio que muestra el Diagnóstico en su raíz (sin protocolo). */
const HOST_DIAGNOSTICO = "diagnostico-arquivaloris.vercel.app";
/**
 * Dominios anteriores: sus áreas privadas redirigen al dominio del sitio.
 * TEMPORAL: HOST_DIAGNOSTICO queda fuera para que las sesiones ya abiertas ahí sigan sirviendo mientras se
 * configura el correo de ingreso (SMTP propio en Supabase). Después, volver a agregarlo a esta lista.
 */
const HOSTS_ANTERIORES = ["arquivaloris.vercel.app"];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // Dirección con la errata con que se pidió la página privada de Kuponika
    const errata = [{ source: "/finaciero-kuponika/:path*", destination: "/financiero-kuponika/:path*", permanent: false }];
    // Las áreas privadas viven solo en el dominio del sitio. Los enlaces de ingreso vuelven a ese
    // dominio y la sesión es por dominio: si alguien pide el enlace desde otro, la cookie de
    // verificación queda allá y el enlace falla. Los parámetros (?next=, token_hash) se conservan.
    return [...errata, ...["/panel", "/panel/:path*", "/erp", "/erp/:path*", "/sala", "/sala/:path*", "/tablero", "/tablero/:path*", "/cliente", "/cliente/:path*", "/auth/:path*"].flatMap((source) =>
      HOSTS_ANTERIORES.map((host) => ({
        source,
        has: [{ type: "host" as const, value: host }],
        destination: `https://${HOST_SITIO}${source}`,
        permanent: false,
      })),
    )];
  },
  async headers() {
    return AREAS_SIN_INDEXAR.map((area) => ({
      source: `${area}/:path*`,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }));
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Dominio del Diagnóstico: su raíz es la portada del Diagnóstico en línea.
        { source: "/", has: [{ type: "host", value: HOST_DIAGNOSTICO }], destination: "/diagnostico/inicio" },
        // Cualquier otro dominio (www.arquivaloris.com, arquivaloris.vercel.app y vistas previas): la landing corporativa.
        { source: "/", missing: [{ type: "host", value: HOST_DIAGNOSTICO }], destination: "/landing/index.html" },
        // Landing publicada bajo www.axistech.cl/arquivaloris (temporal, mientras llega el dominio propio).
        // Axis reenvía estas tres rutas tal cual (rewrite en el next.config de Axis), así que este proyecto
        // también las responde con el prefijo. Son las únicas que la landing necesita: la página, sus
        // imágenes y el formulario al ERP. Al migrar al dominio propio se pueden dejar o quitar sin riesgo.
        { source: "/arquivaloris", destination: "/landing/index.html" },
        { source: "/arquivaloris/landing/:path*", destination: "/landing/:path*" },
        { source: "/arquivaloris/api/contacto", destination: "/api/contacto" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

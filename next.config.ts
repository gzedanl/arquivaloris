import type { NextConfig } from "next";

/** Dominio que muestra el Diagnóstico en su raíz (sin protocolo). */
const HOST_DIAGNOSTICO = "diagnostico-arquivaloris.vercel.app";
/** Dominio de la landing corporativa (sin protocolo). */
const HOST_LANDING = "arquivaloris.vercel.app";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // Las áreas privadas viven en el dominio del sitio (NEXT_PUBLIC_URL_SITIO y Site URL de Supabase).
    // Los enlaces de ingreso vuelven a ese dominio y la sesión es por dominio: si alguien pide el
    // enlace desde la landing, la cookie de verificación quedaría en otro dominio y el enlace fallaría.
    return ["/panel", "/panel/:path*", "/erp", "/erp/:path*", "/sala", "/sala/:path*", "/tablero", "/tablero/:path*", "/auth/:path*"].map((source) => ({
      source,
      has: [{ type: "host" as const, value: HOST_LANDING }],
      destination: `https://${HOST_DIAGNOSTICO}${source}`,
      permanent: false,
    }));
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Dominio del Diagnóstico: su raíz es la portada del Diagnóstico en línea.
        { source: "/", has: [{ type: "host", value: HOST_DIAGNOSTICO }], destination: "/diagnostico/inicio" },
        // Cualquier otro dominio (arquivaloris.vercel.app y vistas previas): la landing corporativa.
        { source: "/", missing: [{ type: "host", value: HOST_DIAGNOSTICO }], destination: "/landing/index.html" },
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

import type { NextConfig } from "next";

/** Dominio que muestra el Diagnóstico en su raíz (sin protocolo). */
const HOST_DIAGNOSTICO = "diagnostico-arquivaloris.vercel.app";
/** Dominios de la landing corporativa (sin protocolo). arquivaloris.com ya redirige a www en Vercel. */
const HOSTS_LANDING = ["www.arquivaloris.com", "arquivaloris.vercel.app"];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // Las áreas privadas viven en el dominio del sitio (NEXT_PUBLIC_URL_SITIO y Site URL de Supabase).
    // Los enlaces de ingreso vuelven a ese dominio y la sesión es por dominio: si alguien pide el
    // enlace desde la landing, la cookie de verificación quedaría en otro dominio y el enlace fallaría.
    return ["/panel", "/panel/:path*", "/erp", "/erp/:path*", "/sala", "/sala/:path*", "/tablero", "/tablero/:path*", "/cliente", "/cliente/:path*", "/auth/:path*"].flatMap((source) =>
      HOSTS_LANDING.map((host) => ({
        source,
        has: [{ type: "host" as const, value: host }],
        destination: `https://${HOST_DIAGNOSTICO}${source}`,
        permanent: false,
      })),
    );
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

import type { NextConfig } from "next";

/** Dominio que muestra el Diagnóstico en su raíz (sin protocolo). */
const HOST_DIAGNOSTICO = "diagnostico-arquivaloris.vercel.app";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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

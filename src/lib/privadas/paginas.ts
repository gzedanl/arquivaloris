import "server-only";

/** Páginas privadas del sitio. El contenido cifrado se carga solo cuando alguien con acceso la pide. */
export const PAGINAS_PRIVADAS = {
  "financiero-kuponika": {
    titulo: "Kuponika · Modelo financiero",
    descripcion: "Modelo financiero v0.2 de Kuponika (Fernando Pérez del Valle), interactivo.",
    contenido: async () => (await import("./financiero-kuponika.cifrado")).CONTENIDO,
  },
} as const;

export type PaginaPrivada = keyof typeof PAGINAS_PRIVADAS;

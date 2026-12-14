/**
 * Marca Arquivaloris. Cambiar aquí los colores cambia sitio, gráficos e informes PDF
 * (los mismos valores están en src/app/globals.css para Tailwind).
 */
export const MARCA = {
  nombre: "Arquivaloris",
  /** Azul marino del isotipo: textos y botones principales. */
  tinta: "#0B1B3A",
  tintaSuave: "#4A5568",
  /** Fondo de la aplicación. */
  fondo: "#F2F5F8",
  borde: "#DCE3EA",
  /** Verde azulado del isotipo: acentos, foco y resaltados. */
  acento: "#0E8577",
  /** Gris del isotipo. */
  gris: "#6E6E6E",
  /** Color de la tríada Financiable (Caja, Riesgo, Evidencia). */
  financiable: "#1F5F8B",
  /** Color de la tríada Operable (Dato, Flujo, Control). */
  operable: "#0E8577",
  alerta: "#B4472E",
};

/**
 * Isotipo Arquivaloris en vectores, para dibujarlo igual en la web (components/Isotipo.tsx)
 * y en los informes PDF (lib/informe/MarcaPdf.tsx). Original: public/marca/arquivaloris-isotipo.svg.
 */
export const ISOTIPO = {
  viewBox: "474 52 512 376",
  /** Ancho ÷ alto, para calcular tamaños. */
  proporcion: 512 / 376,
  rellenos: [
    { d: "M695 62 L765 62 L558 418 L484 418Z", color: MARCA.tinta },
    { d: "M770 82 L906.2 305.3 L806.1 256.3 L735 140Z", color: MARCA.acento },
    { d: "M827 290.5 L927.1 339.5 L975 418 L905 418Z", color: MARCA.acento },
  ],
  trazos: {
    color: MARCA.gris,
    grosor: 13,
    d: ["M608 350 L776 254 L918 323", "M622 342 L622 418", "M778 258 L778 418", "M722 142 L722 268"],
  },
} as const;

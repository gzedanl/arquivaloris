import type { Nivel } from "@/lib/mapa/motor";

export const COLOR_NIVEL: Record<Nivel, { texto: string; borde: string }> = {
  critica: { texto: "text-alerta", borde: "border-alerta" },
  relevante: { texto: "text-financiable", borde: "border-financiable" },
  controlada: { texto: "text-operable", borde: "border-operable" },
  por_verificar: { texto: "text-tinta-suave", borde: "border-gris-marca" },
};

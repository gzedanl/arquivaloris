import type { EstadoServicio } from "@/lib/servicios/catalogo";

export const COLOR_SERVICIO: Record<EstadoServicio, string> = {
  activo: "bg-operable/15 text-operable",
  pausado: "bg-alerta/10 text-alerta",
  terminado: "bg-borde text-tinta-suave",
};

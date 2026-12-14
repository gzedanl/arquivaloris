import type { Color } from "@/lib/sala/calculos";

const ESTADOS_SALA: Record<string, { texto: string; clase: string }> = {
  preparacion: { texto: "En preparación", clase: "bg-acento/15 text-acento" },
  abierta: { texto: "Abierta a inversionistas", clase: "bg-operable/15 text-operable" },
  cerrada: { texto: "Cerrada", clase: "bg-tinta/10 text-tinta-suave" },
};

export function EstadoSala({ estado }: { estado: string }) {
  const e = ESTADOS_SALA[estado] ?? { texto: estado, clase: "" };
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${e.clase}`}>{e.texto}</span>;
}

export const COLOR_SEMAFORO: Record<Color, string> = {
  rojo: "#B4472E",
  amarillo: "#C9962B",
  verde: "#2E7D5B",
};

export function Luz({ color }: { color: Color }) {
  return (
    <span
      aria-label={color}
      className="inline-block h-3 w-3 rounded-full"
      style={{ backgroundColor: COLOR_SEMAFORO[color] }}
    />
  );
}

const ESTADO_ITEM: Record<string, string> = {
  pendiente: "bg-tinta/5 text-tinta-suave",
  en_proceso: "bg-acento/15 text-acento",
  entregado: "bg-financiable/15 text-financiable",
  aprobado: "bg-operable/15 text-operable",
  no_aplica: "bg-tinta/5 text-tinta-suave line-through",
};

export function EstadoItem({ estado, texto }: { estado: string; texto: string }) {
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${ESTADO_ITEM[estado] ?? ""}`}>{texto}</span>;
}

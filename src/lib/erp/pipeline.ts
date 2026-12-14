import { ESTADOS_COMERCIALES, type EstadoComercial } from "@/lib/datos/tipos";
import type { FilaPipeline, Tarea } from "./tipos";

/** Fecha de hoy en Chile, AAAA-MM-DD. */
export function hoyChile(ahora: Date = new Date()): string {
  return ahora.toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
}

/** Suma días a una fecha AAAA-MM-DD (sin husos horarios). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export type Plazo = "hecha" | "vencida" | "hoy" | "semana" | "despues";
export const NOMBRE_PLAZO: Record<Plazo, string> = {
  vencida: "Vencidas",
  hoy: "Hoy",
  semana: "Próximos 7 días",
  despues: "Más adelante",
  hecha: "Hechas",
};

export function plazoTarea(t: Pick<Tarea, "vence" | "hechaAt">, hoy: string): Plazo {
  if (t.hechaAt) return "hecha";
  if (t.vence < hoy) return "vencida";
  if (t.vence === hoy) return "hoy";
  if (t.vence <= sumarDias(hoy, 7)) return "semana";
  return "despues";
}

export function agruparTareas<T extends Pick<Tarea, "vence" | "hechaAt">>(tareas: T[], hoy: string) {
  const grupos: Record<Plazo, T[]> = { vencida: [], hoy: [], semana: [], despues: [], hecha: [] };
  for (const t of tareas) grupos[plazoTarea(t, hoy)].push(t);
  for (const k of Object.keys(grupos) as Plazo[]) {
    grupos[k].sort((a, b) => (k === "hecha" ? (b.hechaAt ?? "").localeCompare(a.hechaAt ?? "") : a.vence.localeCompare(b.vence)));
  }
  return grupos;
}

/**
 * Probabilidad de cierre por etapa, para el valor ponderado del pipeline. Vantra no tenía este dato
 * (sumaba solo lo cotizado); aquí es una regla simple y explícita que se puede ajustar.
 */
export const PROBABILIDAD: Record<EstadoComercial, number> = {
  nuevo: 0.05,
  contactado: 0.1,
  reunion: 0.25,
  propuesta: 0.5,
  cliente: 1,
  descartado: 0,
};

export const ESTADOS_ABIERTOS: EstadoComercial[] = ["nuevo", "contactado", "reunion", "propuesta"];

export interface ColumnaPipeline {
  estado: EstadoComercial;
  filas: FilaPipeline[];
  totalUf: number;
}

export function columnasPipeline(filas: FilaPipeline[]): ColumnaPipeline[] {
  return ESTADOS_COMERCIALES.map((estado) => {
    const propias = filas
      .filter((f) => f.estado === estado)
      .sort((a, b) => {
        if (a.calificado !== b.calificado) return a.calificado ? -1 : 1;
        const v = (b.valorEstimadoUf ?? 0) - (a.valorEstimadoUf ?? 0);
        return v || b.creadaAt.localeCompare(a.creadaAt);
      });
    return { estado, filas: propias, totalUf: propias.reduce((s, f) => s + (f.valorEstimadoUf ?? 0), 0) };
  });
}

export function resumenPipeline(filas: FilaPipeline[]) {
  const abiertas = filas.filter((f) => ESTADOS_ABIERTOS.includes(f.estado));
  const abiertoUf = abiertas.reduce((s, f) => s + (f.valorEstimadoUf ?? 0), 0);
  const ponderadoUf = abiertas.reduce((s, f) => s + (f.valorEstimadoUf ?? 0) * PROBABILIDAD[f.estado], 0);
  const sinResponsable = abiertas.filter((f) => !f.responsable).length;
  const sinValor = abiertas.filter((f) => f.valorEstimadoUf === null).length;
  return { abiertas: abiertas.length, abiertoUf, ponderadoUf, sinResponsable, sinValor, clientes: filas.filter((f) => f.estado === "cliente").length };
}

export const formatoUf = (n: number) => `${n.toLocaleString("es-CL", { maximumFractionDigits: 0 })} UF`;

/** Desfase de Chile continental respecto de UTC (en minutos) en un instante dado. */
function desfaseChile(instante: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Santiago",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(instante)
      .map((x) => [x.type, x.value]),
  );
  const comoUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return Math.round((comoUtc - instante.getTime()) / 60000);
}

/** Convierte una hora local de Chile ("AAAA-MM-DDTHH:MM", como la da un input datetime-local) a ISO UTC. */
export function horaChileAIso(local: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) throw new Error("Fecha y hora inválidas");
  const comoUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let t = comoUtc - desfaseChile(new Date(comoUtc)) * 60000;
  t = comoUtc - desfaseChile(new Date(t)) * 60000; // segunda pasada por si cruza un cambio de horario
  return new Date(t).toISOString();
}

/** Formato corto en hora de Chile. */
export const fechaHoraChile = (iso: string) =>
  new Date(iso).toLocaleString("es-CL", { timeZone: "America/Santiago", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const fechaChile = (aaaammdd: string) =>
  new Date(`${aaaammdd}T12:00:00Z`).toLocaleDateString("es-CL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

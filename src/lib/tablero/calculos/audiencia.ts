/**
 * Perfil medio: audiencia por mes y soporte, e indicadores que la cruzan con los ingresos y los costos.
 *
 * Al juntar las mediciones de un mes: visitas, páginas vistas y puntos de audiencia se suman; oyentes y
 * rating se promedian. Los usuarios únicos no se pueden sumar día a día (un usuario vuelve varias veces):
 * si el archivo trae más de un dato de usuarios en el mes, la suma se marca como aproximada.
 */
import type { MedicionAudiencia, Metrica, Soporte } from "../tipos";

export const NOMBRE_METRICA: Record<Metrica, string> = {
  visitas: "Visitas",
  usuarios: "Usuarios únicos",
  paginas_vistas: "Páginas vistas",
  oyentes: "Oyentes",
  rating: "Rating",
  puntos_audiencia: "Puntos de audiencia",
};

export const AGREGACION: Record<Metrica, "suma" | "promedio"> = {
  visitas: "suma",
  usuarios: "suma",
  paginas_vistas: "suma",
  oyentes: "promedio",
  rating: "promedio",
  puntos_audiencia: "suma",
};

/** Métrica principal de cada soporte, para los indicadores cruzados. */
export const METRICA_PRINCIPAL: Record<Soporte, Metrica[]> = {
  portal: ["visitas", "usuarios", "paginas_vistas"],
  radio: ["oyentes"],
  tv_cable: ["rating", "puntos_audiencia"],
  otro: [],
};

export interface ValorAudiencia {
  valor: number;
  mediciones: number;
  aproximado: boolean;
}

const clave = (mes: string, soporte: string, metrica: string) => `${mes}|${soporte}|${metrica}`;

/** Audiencia por mes, soporte y métrica. */
export function audienciaMensual(mediciones: MedicionAudiencia[]): Map<string, ValorAudiencia> {
  const acum = new Map<string, { suma: number; n: number; fechas: Set<string> }>();
  for (const m of mediciones) {
    const k = clave(m.fecha.slice(0, 7), m.soporte, m.metrica);
    const a = acum.get(k) ?? { suma: 0, n: 0, fechas: new Set<string>() };
    a.suma += m.valor;
    a.n += 1;
    a.fechas.add(m.fecha);
    acum.set(k, a);
  }
  const r = new Map<string, ValorAudiencia>();
  for (const [k, a] of acum) {
    const metrica = k.split("|")[2] as Metrica;
    r.set(k, {
      valor: AGREGACION[metrica] === "suma" ? a.suma : a.suma / a.n,
      mediciones: a.n,
      aproximado: metrica === "usuarios" && a.fechas.size > 1,
    });
  }
  return r;
}

export function valorAudiencia(mapa: Map<string, ValorAudiencia>, mes: string, soporte: Soporte, metrica: Metrica): number | null {
  return mapa.get(clave(mes, soporte, metrica))?.valor ?? null;
}

/** Soportes y métricas que tienen datos, en el orden de SOPORTES y METRICAS. */
export function metricasConDatos(mediciones: MedicionAudiencia[]): { soporte: Soporte; metrica: Metrica }[] {
  const vistos = new Set(mediciones.map((m) => `${m.soporte}|${m.metrica}`));
  const r: { soporte: Soporte; metrica: Metrica }[] = [];
  for (const soporte of Object.keys(METRICA_PRINCIPAL) as Soporte[]) {
    for (const metrica of Object.keys(NOMBRE_METRICA) as Metrica[]) if (vistos.has(`${soporte}|${metrica}`)) r.push({ soporte, metrica });
  }
  return r;
}

export interface Cruces {
  /** Ingresos del portal por cada mil visitas. */
  ingresoPorMilVisitas: number | null;
  /** Costos del portal (directos y compartidos) por cada mil visitas. */
  costoPorMilVisitas: number | null;
  /** Ingresos de la radio por oyente promedio. */
  ingresoPorOyente: number | null;
  /** Ingresos de la TV por punto de rating promedio. */
  ingresoPorPuntoRating: number | null;
}

const div = (a: number | undefined, b: number | null, factor = 1) => (a === undefined || b === null || b <= 0 ? null : (a / b) * factor);

/** Indicadores que cruzan ingresos y costos de un mes con la audiencia del mismo mes. */
export function cruces(
  mapa: Map<string, ValorAudiencia>,
  mes: string,
  ingresos: Partial<Record<Soporte, number>>,
  costos: Partial<Record<Soporte, number>>,
): Cruces {
  const visitas = valorAudiencia(mapa, mes, "portal", "visitas");
  return {
    ingresoPorMilVisitas: div(ingresos.portal, visitas, 1000),
    costoPorMilVisitas: div(costos.portal, visitas, 1000),
    ingresoPorOyente: div(ingresos.radio, valorAudiencia(mapa, mes, "radio", "oyentes")),
    ingresoPorPuntoRating: div(ingresos.tv_cable, valorAudiencia(mapa, mes, "tv_cable", "rating")),
  };
}

/**
 * Perfil medio: cifras de un mes (margen por línea, audiencia y cruces) a partir del análisis, para el
 * Resumen, la pestaña Audiencia y el informe PDF.
 */
import { cruces, valorAudiencia, type Cruces } from "./calculos/audiencia";
import type { Analisis } from "./calculos/analisis";
import { margenPorLinea, type MargenPorLinea } from "./calculos/lineas";
import { finDeMes, sumarMeses } from "./fechas";
import { medioDe, type Supuestos } from "./supuestos";
import type { DatosTablero, Soporte } from "./tipos";

export interface MesMedio {
  mes: string;
  margen: MargenPorLinea;
  ingresos: Partial<Record<Soporte, number>>;
  cruces: Cruces;
  visitas: number | null;
  oyentes: number | null;
  rating: number | null;
}

/** Último mes cerrado a la fecha de corte. */
export const mesCerrado = (corte: string) => (corte >= finDeMes(corte.slice(0, 7)) ? corte.slice(0, 7) : sumarMeses(corte.slice(0, 7), -1));

export function cifrasMes(a: Analisis, datos: DatosTablero, s: Supuestos, mes: string): MesMedio {
  const hasta = finDeMes(mes) > a.corte ? a.corte : finDeMes(mes);
  const delMes = a.lineas.filter((l) => l.fecha.startsWith(mes));
  const margen = margenPorLinea(delMes, datos.costos, `${mes}-01`, hasta, medioDe(s).compartidos);
  const ingresos: Partial<Record<Soporte, number>> = {};
  const costos: Partial<Record<Soporte, number>> = {};
  for (const f of margen.porSoporte) {
    ingresos[f.clave as Soporte] = f.ingresos;
    costos[f.clave as Soporte] = f.costosDirectos + f.compartidos;
  }
  const aud = a.medio?.audiencia ?? new Map();
  return {
    mes,
    margen,
    ingresos,
    cruces: cruces(aud, mes, ingresos, costos),
    visitas: valorAudiencia(aud, mes, "portal", "visitas"),
    oyentes: valorAudiencia(aud, mes, "radio", "oyentes"),
    rating: valorAudiencia(aud, mes, "tv_cable", "rating"),
  };
}

/** Los últimos `n` meses hasta `hasta`, del más antiguo al más reciente. */
export function ultimosMeses(hasta: string, n = 12): string[] {
  return Array.from({ length: n }, (_, i) => sumarMeses(hasta, i - n + 1));
}

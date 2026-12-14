/**
 * Junta todos los cálculos del tablero a partir de los datos cargados y los supuestos.
 * Todo se calcula a la "fecha de corte": la fecha más reciente de los datos cargados.
 */
import { finDeMes, mesDe, mesesEntre, sumarMeses } from "../fechas";
import type { Supuestos } from "../supuestos";
import type { DatosTablero, Indicadores, LineaBase, Metas } from "../tipos";
import { comportamientoPago, deudores, fotoCartera, historiaCartera, montoRecuperado } from "./cartera";
import { proyectarCaja } from "./caja";
import { conciliar } from "./conciliacion";
import { costearLineas, margenTotal, type LineaCosteada } from "./margen";

export function fechaCorte(datos: DatosTablero): string | null {
  let max: string | null = null;
  const ver = (f: string | null | undefined) => {
    if (f && (!max || f > max)) max = f;
  };
  for (const l of datos.ventas) ver(l.fecha);
  for (const m of datos.banco) ver(m.fecha);
  for (const c of datos.cobros) {
    ver(c.emision);
    ver(c.fechaPago);
  }
  return max;
}

export function costear(datos: DatosTablero, s: Supuestos): LineaCosteada[] {
  return costearLineas(datos.ventas, s.margen, comportamientoPago(datos.cobros));
}

/** Los cuatro indicadores del programa para un mes (al cierre, o a la fecha de corte si es el mes en curso). */
export function indicadoresMes(datos: DatosTablero, lineas: LineaCosteada[], mes: string, corte: string): Indicadores {
  const fecha = finDeMes(mes) > corte ? corte : finDeMes(mes);
  const foto = datos.cobros.length ? fotoCartera(datos.cobros, fecha, corte) : null;
  const delMes = lineas.filter((l) => l.fecha.startsWith(mes));
  const total = delMes.length ? margenTotal(delMes) : null;
  return {
    diasCalle: foto?.diasCalle ?? null,
    carteraVencida30: foto && foto.saldo > 0 ? foto.vencida30 / foto.saldo : null,
    montoRecuperado: datos.cobros.length ? montoRecuperado(datos.cobros, mes) : null,
    margenContribucion: total?.pctContribucion ?? null,
  };
}

/** Meses con datos, del más antiguo al de corte. */
export function mesesConDatos(datos: DatosTablero, corte: string): string[] {
  let min = mesDe(corte);
  for (const l of datos.ventas) if (l.fecha.slice(0, 7) < min) min = l.fecha.slice(0, 7);
  for (const c of datos.cobros) if (c.emision.slice(0, 7) < min) min = c.emision.slice(0, 7);
  // No más de 24 meses hacia atrás.
  const tope = sumarMeses(mesDe(corte), -23);
  return mesesEntre(min < tope ? tope : min, mesDe(corte));
}

export type Sentido = "menos" | "mas";
export const SENTIDO: Record<keyof Indicadores, Sentido> = {
  diasCalle: "menos",
  carteraVencida30: "menos",
  montoRecuperado: "mas",
  margenContribucion: "mas",
};
export const NOMBRE_INDICADOR: Record<keyof Indicadores, string> = {
  diasCalle: "Días de calle",
  carteraVencida30: "Cartera vencida a más de 30 días",
  montoRecuperado: "Monto recuperado en el mes",
  margenContribucion: "Margen de contribución",
};

/** Avance hacia la meta desde la línea base: 0 = en la base, 1 = meta lograda. */
export function avance(indicador: keyof Indicadores, base: number | null, actual: number | null, meta: number | null | undefined) {
  if (base === null || actual === null || meta === null || meta === undefined || meta === base) return null;
  return (actual - base) / (meta - base);
}

export function analizar(datos: DatosTablero, s: Supuestos, lineaBase: LineaBase | null = null, metas: Metas = {}) {
  const corte = fechaCorte(datos);
  if (!corte) return null;
  const lineas = costear(datos, s);
  const meses = mesesConDatos(datos, corte);
  const indicadores = meses.map((mes) => ({ mes, ...indicadoresMes(datos, lineas, mes, corte) }));
  return {
    corte,
    lineas,
    meses,
    indicadores,
    actual: indicadores[indicadores.length - 1],
    cartera: fotoCartera(datos.cobros, corte, corte),
    historiaCartera: historiaCartera(datos.cobros, meses, corte),
    deudores: deudores(datos.cobros, corte, datos.compromisos),
    caja: {
      base: proyectarCaja(datos, s, corte, "base"),
      estresado: proyectarCaja(datos, s, corte, "estresado"),
    },
    conciliacion: conciliar(datos.ventas, datos.sii),
    lineaBase,
    metas,
  };
}
export type Analisis = NonNullable<ReturnType<typeof analizar>>;

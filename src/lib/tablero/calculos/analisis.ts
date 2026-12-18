/**
 * Junta todos los cálculos del tablero a partir de los datos cargados y los supuestos.
 * Todo se calcula a la "fecha de corte": la fecha más reciente de los datos cargados.
 */
import { finDeMes, mesDe, mesesEntre, sumarMeses } from "../fechas";
import { clasificarVentas, tiposPorCliente } from "../clasificar";
import { PERFIL_POR_DEFECTO, type Perfil } from "../perfiles";
import { medioDe, type Supuestos, type SupuestosMedio } from "../supuestos";
import type { DatosTablero, Indicadores, LineaBase, Metas, Soporte, TipoCliente } from "../tipos";
import { audienciaMensual, cruces, type ValorAudiencia } from "./audiencia";
import { comportamientoPago, deudores, fotoCartera, historiaCartera, montoRecuperado } from "./cartera";
import { proyectarCaja } from "./caja";
import { conciliar } from "./conciliacion";
import { margenPorLinea } from "./lineas";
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

/**
 * Líneas de venta con flete y costo financiero. En el perfil medio, primero se les asigna soporte y tipo
 * de cliente, y no hay flete.
 */
export function costear(datos: DatosTablero, s: Supuestos, perfil: Perfil = PERFIL_POR_DEFECTO): LineaCosteada[] {
  if (perfil === "medio") {
    const ventas = clasificarVentas(datos.ventas, medioDe(s));
    return costearLineas(ventas, { ...s.margen, fletes: [], fletePorEntrega: 0 }, comportamientoPago(datos.cobros));
  }
  return costearLineas(datos.ventas, s.margen, comportamientoPago(datos.cobros));
}

/** Lo que el perfil medio necesita además de las líneas: supuestos, tipo de cada cliente y audiencia por mes. */
export interface ContextoMedio {
  supuestos: SupuestosMedio;
  tipos: Map<string, TipoCliente>;
  audiencia: Map<string, ValorAudiencia>;
}

export function contextoMedio(datos: DatosTablero, s: Supuestos, lineas: LineaCosteada[]): ContextoMedio {
  const m = medioDe(s);
  return { supuestos: m, tipos: tiposPorCliente(lineas, datos.cobros, m), audiencia: audienciaMensual(datos.audiencia) };
}

/** Documentos por cobrar de los clientes municipales. */
export const cobrosMunicipales = (datos: DatosTablero, ctx: ContextoMedio) => datos.cobros.filter((c) => ctx.tipos.get(c.clienteCodigo) === "municipal");

/**
 * Indicadores del programa para un mes (al cierre, o a la fecha de corte si es el mes en curso).
 * Con contexto del medio se calculan además los del perfil medio, y el margen de contribución pasa a ser
 * la contribución directa por línea (null si el mes no tiene costos cargados).
 */
export function indicadoresMes(datos: DatosTablero, lineas: LineaCosteada[], mes: string, corte: string, medio: ContextoMedio | null = null): Indicadores {
  const fecha = finDeMes(mes) > corte ? corte : finDeMes(mes);
  const foto = datos.cobros.length ? fotoCartera(datos.cobros, fecha, corte) : null;
  const delMes = lineas.filter((l) => l.fecha.startsWith(mes));
  const total = delMes.length ? margenTotal(delMes) : null;
  const base: Indicadores = {
    diasCalle: foto?.diasCalle ?? null,
    carteraVencida30: foto && foto.saldo > 0 ? foto.vencida30 / foto.saldo : null,
    montoRecuperado: datos.cobros.length ? montoRecuperado(datos.cobros, mes) : null,
    margenContribucion: total?.pctContribucion ?? null,
  };
  if (!medio) return base;

  const m = margenPorLinea(delMes, datos.costos, `${mes}-01`, fecha, medio.supuestos.compartidos);
  const municipales = cobrosMunicipales(datos, medio);
  const ingresos: Partial<Record<Soporte, number>> = {};
  for (const f of m.porSoporte) ingresos[f.clave as Soporte] = f.ingresos;
  return {
    ...base,
    margenContribucion: delMes.length && m.mesesConCostos.length ? m.total.pctContribucion : null,
    diasCalleMunicipal: municipales.length ? fotoCartera(municipales, fecha, corte).diasCalle : null,
    ingresoPorMilVisitas: cruces(medio.audiencia, mes, ingresos, {}).ingresoPorMilVisitas,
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
  diasCalleMunicipal: "menos",
  ingresoPorMilVisitas: "mas",
};
export const NOMBRE_INDICADOR: Record<keyof Indicadores, string> = {
  diasCalle: "Días de calle",
  carteraVencida30: "Cartera vencida a más de 30 días",
  montoRecuperado: "Monto recuperado en el mes",
  margenContribucion: "Margen de contribución",
  diasCalleMunicipal: "Días de calle de municipios",
  ingresoPorMilVisitas: "Ingreso por cada mil visitas del portal",
};

/** Avance hacia la meta desde la línea base: 0 = en la base, 1 = meta lograda. */
export function avance(indicador: keyof Indicadores, base: number | null | undefined, actual: number | null | undefined, meta: number | null | undefined) {
  if (base === null || base === undefined || actual === null || actual === undefined || meta === null || meta === undefined || meta === base) return null;
  return (actual - base) / (meta - base);
}

export function analizar(datos: DatosTablero, s: Supuestos, lineaBase: LineaBase | null = null, metas: Metas = {}, perfil: Perfil = PERFIL_POR_DEFECTO) {
  const corte = fechaCorte(datos);
  if (!corte) return null;
  const lineas = costear(datos, s, perfil);
  const medio = perfil === "medio" ? contextoMedio(datos, s, lineas) : null;
  const meses = mesesConDatos(datos, corte);
  const indicadores = meses.map((mes) => ({ mes, ...indicadoresMes(datos, lineas, mes, corte, medio) }));
  return {
    perfil,
    medio,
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

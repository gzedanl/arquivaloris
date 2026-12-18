/**
 * Caja a 13 semanas.
 *
 * Saldo de hoy (última cartola) más cobros esperados según cómo paga históricamente cada cliente,
 * más el cobro de las ventas futuras, menos proveedores, remuneraciones, impuestos y egresos fijos.
 *
 * Escenario base: cada documento abierto se cobra en su vencimiento más el atraso histórico del
 * cliente. Lo que ya debió pagarse se espera en la semana 1, salvo lo que tiene más días de atraso
 * que el umbral de incobrable: de eso se espera la mitad en la semana 4.
 *
 * Escenario estresado: ventas futuras más bajas, todos los cobros con días adicionales de atraso y
 * nada de lo muy atrasado.
 */
import { diaDelMes, diasEntre, mesesEntre, sumarDias } from "../fechas";
import type { Supuestos } from "../supuestos";
import type { DatosTablero } from "../tipos";
import { comportamientoPago } from "./cartera";
import { IVA } from "./margen";

export const SEMANAS = 13;

export interface SemanaCaja {
  n: number;
  desde: string;
  hasta: string;
  saldoInicial: number;
  cobrosCartera: number;
  cobrosVentasNuevas: number;
  proveedores: number;
  remuneraciones: number;
  impuestos: number;
  otros: number;
  saldoFinal: number;
}

export interface ProyeccionCaja {
  escenario: "base" | "estresado";
  saldoHoy: number;
  semanas: SemanaCaja[];
  saldoMinimo: { semana: number; saldo: number };
  /** Primera semana con saldo final bajo cero, si la hay. */
  primeraNegativa: number | null;
  /** Primera semana bajo el saldo mínimo definido en los supuestos. */
  primeraBajoMinimo: number | null;
}

export interface BaseProyeccion {
  saldoHoy: number;
  fechaSaldo: string | null;
  ventaSemanalNeta: number;
  compraSemanalNeta: number;
  diasPagoGeneral: number;
}

/** Saldo de hoy: el último saldo de la cartola (o la suma de movimientos si no trae saldo). */
export function saldoBanco(banco: DatosTablero["banco"]): { saldo: number; fecha: string | null } {
  if (banco.length === 0) return { saldo: 0, fecha: null };
  const ordenados = [...banco].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const conSaldo = ordenados.filter((m) => m.saldo !== null);
  const ultimaFecha = ordenados[ordenados.length - 1].fecha;
  if (conSaldo.length === 0) return { saldo: ordenados.reduce((s, m) => s + m.monto, 0), fecha: ultimaFecha };
  // Si hay varias cuentas, se suma el último saldo de cada una.
  const porCuenta = new Map<string, number>();
  for (const m of conSaldo) porCuenta.set(m.cuenta ?? "", m.saldo!);
  return { saldo: [...porCuenta.values()].reduce((a, b) => a + b, 0), fecha: ultimaFecha };
}

export function baseProyeccion(datos: DatosTablero, s: Supuestos, corte: string): BaseProyeccion {
  const desde = sumarDias(corte, -7 * s.caja.semanasHistoria + 1);
  const semanas = s.caja.semanasHistoria;
  const ventas = datos.ventas.filter((l) => l.fecha >= desde && l.fecha <= corte).reduce((a, l) => a + l.ventaNeta, 0);
  const comprasSii = datos.sii
    .filter((d) => d.libro === "compras" && d.fecha >= desde && d.fecha <= corte)
    .reduce((a, d) => a + (d.tipoDoc === 61 ? -1 : 1) * (d.neto + d.exento), 0);
  // Sin registro de compras, se usa el costo de lo vendido como aproximación de las compras.
  const costoVendido = datos.ventas.filter((l) => l.fecha >= desde && l.fecha <= corte).reduce((a, l) => a + l.costo, 0);
  // Un medio no tiene costo de lo vendido: se usan sus costos cargados, sin remuneraciones (van en Supuestos).
  const compras = comprasSii > 0 ? comprasSii : costoVendido > 0 ? costoVendido : costosNoRemuneraciones(datos, desde, corte, semanas);
  const banco = saldoBanco(datos.banco);
  return {
    saldoHoy: banco.saldo,
    fechaSaldo: banco.fecha,
    ventaSemanalNeta: ventas / semanas,
    compraSemanalNeta: compras / semanas,
    diasPagoGeneral: comportamientoPago(datos.cobros).get("*")!.diasPago,
  };
}

const ES_REMUNERACION = /sueld|remuner|honorar|leyes sociales|imposic|previsi|finiquit|personal/i;

/** Costos mensuales cargados (sin remuneraciones) llevados a las semanas de historia. */
function costosNoRemuneraciones(datos: DatosTablero, desde: string, corte: string, semanas: number): number {
  const filas = (datos.costos ?? []).filter((c) => !ES_REMUNERACION.test(`${c.concepto} ${c.centro ?? ""}`));
  const meses = new Map<string, number>();
  for (const c of filas) {
    const mes = c.fecha.slice(0, 7);
    if (mes >= desde.slice(0, 7) && mes <= corte.slice(0, 7)) meses.set(mes, (meses.get(mes) ?? 0) + c.monto);
  }
  if (meses.size === 0) return 0;
  const promedioMensual = [...meses.values()].reduce((a, b) => a + b, 0) / meses.size;
  return ((promedioMensual * 12) / 52) * semanas;
}

export function proyectarCaja(
  datos: DatosTablero,
  s: Supuestos,
  corte: string,
  escenario: "base" | "estresado",
): ProyeccionCaja {
  const est = escenario === "estresado";
  const b = baseProyeccion(datos, s, corte);
  const semanas: SemanaCaja[] = Array.from({ length: SEMANAS }, (_, i) => ({
    n: i + 1,
    desde: sumarDias(corte, 7 * i + 1),
    hasta: sumarDias(corte, 7 * (i + 1)),
    saldoInicial: 0,
    cobrosCartera: 0,
    cobrosVentasNuevas: 0,
    proveedores: 0,
    remuneraciones: 0,
    impuestos: 0,
    otros: 0,
    saldoFinal: 0,
  }));
  const fin = semanas[SEMANAS - 1].hasta;
  /** Semana (índice) de una fecha; las fechas pasadas caen en la semana 1. */
  const semanaDe = (fecha: string) => {
    const d = diasEntre(corte, fecha);
    if (d <= 0) return 0;
    const i = Math.floor((d - 1) / 7);
    return i < SEMANAS ? i : null;
  };
  const atrasoExtra = est ? s.estresado.atrasoDias : 0;

  // 1. Cobros de la cartera abierta.
  const comp = comportamientoPago(datos.cobros);
  for (const c of datos.cobros) {
    if (c.saldo <= 0 || c.fechaPago) continue;
    const atrasoHoy = diasEntre(c.vencimiento, corte);
    if (atrasoHoy > s.estresado.incobrableDias) {
      if (est) continue;
      semanas[3].cobrosCartera += c.saldo * 0.5;
      continue;
    }
    const atrasoCliente = comp.get(c.clienteCodigo)?.atraso ?? comp.get("*")!.atraso;
    let esperado = sumarDias(c.vencimiento, Math.round(atrasoCliente));
    if (esperado <= corte) esperado = sumarDias(corte, 1);
    const i = semanaDe(sumarDias(esperado, atrasoExtra));
    if (i !== null) semanas[i].cobrosCartera += c.saldo;
  }

  // 2. Cobro de las ventas futuras: la venta semanal promedio (con IVA) se cobra según los días de pago promedio.
  const factor = est ? 1 - s.estresado.caidaVentas : 1;
  const ventaSemanal = b.ventaSemanalNeta * (1 + IVA) * factor;
  const rezago = b.diasPagoGeneral + atrasoExtra;
  for (let w = 0; w < SEMANAS; w++) {
    const fechaVenta = sumarDias(semanas[w].desde, 3);
    const i = semanaDe(sumarDias(fechaVenta, Math.round(rezago)));
    if (i !== null && i >= w) semanas[i].cobrosVentasNuevas += ventaSemanal;
  }

  // 3. Proveedores: documentos abiertos por vencimiento y compras futuras al plazo promedio.
  for (const p of datos.pagos) {
    if (p.saldo <= 0) continue;
    const i = semanaDe(p.vencimiento);
    if (i !== null) semanas[i].proveedores += p.saldo;
  }
  // Las compras siguen al nivel de ventas del escenario (se compra para vender).
  const compraSemanal = b.compraSemanalNeta * (1 + IVA) * factor;
  for (let w = 0; w < SEMANAS; w++) {
    const i = semanaDe(sumarDias(semanas[w].desde, 3 + s.caja.plazoProveedores));
    if (i !== null && i >= w) semanas[i].proveedores += compraSemanal;
  }

  // 4. Remuneraciones, impuestos (IVA neto + PPM sobre el mes anterior) y egresos fijos.
  const meses = mesesEntre(semanas[0].desde.slice(0, 7), fin.slice(0, 7));
  const ventaMensual = (b.ventaSemanalNeta * factor * 52) / 12;
  const compraMensual = (b.compraSemanalNeta * factor * 52) / 12;
  const impuestoMensual = Math.max(0, (ventaMensual - compraMensual) * IVA) + ventaMensual * s.caja.tasaPpm;
  for (const mes of meses) {
    const fRem = diaDelMes(mes, s.caja.diaRemuneraciones);
    const iRem = fRem > corte ? semanaDe(fRem) : null;
    if (iRem !== null) semanas[iRem].remuneraciones += s.caja.remuneracionesMensuales;
    const fImp = diaDelMes(mes, s.caja.diaImpuestos);
    const iImp = fImp > corte ? semanaDe(fImp) : null;
    if (iImp !== null) semanas[iImp].impuestos += impuestoMensual;
    for (const e of s.caja.egresos) {
      if (e.frecuencia !== "mensual" || !e.dia) continue;
      const f = diaDelMes(mes, e.dia);
      const i = f > corte ? semanaDe(f) : null;
      if (i !== null) semanas[i].otros += e.monto;
    }
  }
  for (const e of s.caja.egresos) {
    if (e.frecuencia !== "unica" || !e.fecha) continue;
    const i = semanaDe(e.fecha);
    if (i !== null) semanas[i].otros += e.monto;
  }

  // 5. Saldos encadenados.
  let saldo = b.saldoHoy;
  let minimo = { semana: 1, saldo: Infinity };
  let primeraNegativa: number | null = null;
  let primeraBajoMinimo: number | null = null;
  for (const w of semanas) {
    w.saldoInicial = saldo;
    saldo += w.cobrosCartera + w.cobrosVentasNuevas - w.proveedores - w.remuneraciones - w.impuestos - w.otros;
    w.saldoFinal = saldo;
    if (saldo < minimo.saldo) minimo = { semana: w.n, saldo };
    if (saldo < 0 && primeraNegativa === null) primeraNegativa = w.n;
    if (saldo < s.caja.saldoMinimo && primeraBajoMinimo === null) primeraBajoMinimo = w.n;
  }
  return { escenario, saldoHoy: b.saldoHoy, semanas, saldoMinimo: minimo, primeraNegativa, primeraBajoMinimo };
}

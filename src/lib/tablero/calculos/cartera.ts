/**
 * Cartera: días de calle, antigüedad de la deuda, mayores deudores, comportamiento de pago
 * de cada cliente y orden de cobranza.
 */
import { diasEntre, finDeMes, sumarDias } from "../fechas";
import type { Compromiso, DocumentoCobro } from "../tipos";

export interface ComportamientoPago {
  /** Días promedio desde la emisión hasta el pago, ponderado por monto. */
  diasPago: number;
  /** Días promedio de atraso sobre el vencimiento (0 si paga a tiempo o antes). */
  atraso: number;
  documentosPagados: number;
}

/** Comportamiento histórico de pago por cliente, más el promedio de toda la cartera ("*"). */
export function comportamientoPago(cobros: DocumentoCobro[]): Map<string, ComportamientoPago> {
  const acum = new Map<string, { m: number; d: number; a: number; n: number }>();
  const sumar = (k: string, monto: number, d: number, a: number) => {
    const x = acum.get(k) ?? { m: 0, d: 0, a: 0, n: 0 };
    x.m += monto;
    x.d += monto * d;
    x.a += monto * a;
    x.n += 1;
    acum.set(k, x);
  };
  for (const c of cobros) {
    if (!c.fechaPago || c.monto <= 0) continue;
    const d = Math.max(0, diasEntre(c.emision, c.fechaPago));
    const a = Math.max(0, diasEntre(c.vencimiento, c.fechaPago));
    sumar(c.clienteCodigo, c.monto, d, a);
    sumar("*", c.monto, d, a);
  }
  const r = new Map<string, ComportamientoPago>();
  for (const [k, x] of acum) r.set(k, { diasPago: x.d / x.m, atraso: x.a / x.m, documentosPagados: x.n });
  if (!r.has("*")) r.set("*", { diasPago: 30, atraso: 0, documentosPagados: 0 });
  return r;
}

/** Saldo de un documento a una fecha: el monto si estaba emitido y no pagado; si es hoy, el saldo actual. */
function saldoAl(c: DocumentoCobro, fecha: string, corte: string): number {
  if (c.emision > fecha) return 0;
  if (c.fechaPago && c.fechaPago <= fecha) return 0;
  return fecha >= corte ? c.saldo : c.monto;
}

export const TRAMOS = [
  { id: "por_vencer", nombre: "Por vencer", min: -Infinity, max: 0 },
  { id: "1_30", nombre: "1 a 30 días", min: 1, max: 30 },
  { id: "31_60", nombre: "31 a 60 días", min: 31, max: 60 },
  { id: "61_90", nombre: "61 a 90 días", min: 61, max: 90 },
  { id: "mas_90", nombre: "Más de 90 días", min: 91, max: Infinity },
] as const;
export type TramoId = (typeof TRAMOS)[number]["id"];

export function tramoDe(diasAtraso: number): TramoId {
  return TRAMOS.find((t) => diasAtraso >= t.min && diasAtraso <= t.max)!.id;
}

export interface FotoCartera {
  fecha: string;
  saldo: number;
  tramos: Record<TramoId, number>;
  /** Vencida a más de 30, 60 y 90 días (montos). */
  vencida30: number;
  vencida60: number;
  vencida90: number;
  /** Días de calle: saldo ÷ ventas a crédito de los últimos 90 días × 90. */
  diasCalle: number | null;
}

/** Foto de la cartera a una fecha (hoy o el cierre de un mes pasado). */
export function fotoCartera(cobros: DocumentoCobro[], fecha: string, corte: string): FotoCartera {
  const tramos = Object.fromEntries(TRAMOS.map((t) => [t.id, 0])) as Record<TramoId, number>;
  let saldo = 0;
  let v30 = 0;
  let v60 = 0;
  let v90 = 0;
  let ventas90 = 0;
  const inicio90 = sumarDias(fecha, -89);
  for (const c of cobros) {
    if (c.emision >= inicio90 && c.emision <= fecha) ventas90 += c.monto;
    const s = saldoAl(c, fecha, corte);
    if (s <= 0) continue;
    const atraso = diasEntre(c.vencimiento, fecha);
    saldo += s;
    tramos[tramoDe(atraso)] += s;
    if (atraso > 30) v30 += s;
    if (atraso > 60) v60 += s;
    if (atraso > 90) v90 += s;
  }
  return {
    fecha,
    saldo,
    tramos,
    vencida30: v30,
    vencida60: v60,
    vencida90: v90,
    diasCalle: ventas90 > 0 ? (saldo / ventas90) * 90 : null,
  };
}

/** Pagos del mes de documentos que al pagarse tenían más de 30 días de atraso. */
export function montoRecuperado(cobros: DocumentoCobro[], mes: string): number {
  let total = 0;
  for (const c of cobros) {
    if (!c.fechaPago || c.fechaPago.slice(0, 7) !== mes) continue;
    if (diasEntre(c.vencimiento, c.fechaPago) > 30) total += c.monto;
  }
  return total;
}

export interface Deudor {
  clienteCodigo: string;
  clienteNombre: string;
  saldo: number;
  vencido: number;
  /** Días de atraso del documento más antiguo abierto. */
  atrasoMaximo: number;
  documentos: number;
  tramos: Record<TramoId, number>;
  comportamiento: ComportamientoPago | null;
  /** Puntaje de prioridad de cobranza: monto vencido ponderado por antigüedad. */
  prioridad: number;
  compromiso: Compromiso | null;
}

/** Deudores con saldo abierto, ordenados por prioridad de cobranza. */
export function deudores(cobros: DocumentoCobro[], corte: string, compromisos: Compromiso[] = []): Deudor[] {
  const comp = comportamientoPago(cobros);
  const porCliente = new Map<string, Deudor>();
  for (const c of cobros) {
    if (c.saldo <= 0 || c.fechaPago) continue;
    const atraso = diasEntre(c.vencimiento, corte);
    const d =
      porCliente.get(c.clienteCodigo) ??
      ({
        clienteCodigo: c.clienteCodigo,
        clienteNombre: c.clienteNombre,
        saldo: 0,
        vencido: 0,
        atrasoMaximo: -Infinity,
        documentos: 0,
        tramos: Object.fromEntries(TRAMOS.map((t) => [t.id, 0])) as Record<TramoId, number>,
        comportamiento: comp.get(c.clienteCodigo) ?? null,
        prioridad: 0,
        compromiso: null,
      } satisfies Deudor);
    d.saldo += c.saldo;
    d.documentos += 1;
    d.tramos[tramoDe(atraso)] += c.saldo;
    if (atraso > 0) {
      d.vencido += c.saldo;
      // Más antiguo pesa más: cada 30 días de atraso suma una vez el monto.
      d.prioridad += c.saldo * (1 + atraso / 30);
    }
    d.atrasoMaximo = Math.max(d.atrasoMaximo, atraso);
    porCliente.set(c.clienteCodigo, d);
  }
  const pendientes = compromisos.filter((k) => k.cumplido === null).sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const d of porCliente.values()) {
    d.compromiso = pendientes.find((k) => k.clienteCodigo === d.clienteCodigo) ?? null;
  }
  return [...porCliente.values()].sort((a, b) => b.prioridad - a.prioridad || b.saldo - a.saldo);
}

/** Historia mensual de la cartera (cierre de cada mes; el mes del corte, a la fecha de corte). */
export function historiaCartera(cobros: DocumentoCobro[], meses: string[], corte: string) {
  return meses.map((mes) => {
    const fecha = finDeMes(mes) > corte ? corte : finDeMes(mes);
    return { mes, ...fotoCartera(cobros, fecha, corte), recuperado: montoRecuperado(cobros, mes) };
  });
}

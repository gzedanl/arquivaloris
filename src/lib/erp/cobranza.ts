import type { ItemPropuesta } from "./propuestas";

export const MONEDAS = ["UF", "CLP", "USD"] as const;
export type Moneda = (typeof MONEDAS)[number];
export const ESTADOS_COBRO = ["pendiente", "facturado", "pagado", "anulado"] as const;
export type EstadoCobro = (typeof ESTADOS_COBRO)[number];
export type OrigenCobro = "unico" | "mensual" | "exito" | "otro";

export const NOMBRE_ESTADO_COBRO: Record<EstadoCobro | "vencido", string> = {
  pendiente: "Por facturar",
  facturado: "Facturado, por pagar",
  pagado: "Pagado",
  anulado: "Anulado",
  vencido: "Vencido",
};

export interface CobroBase {
  moneda: Moneda;
  monto: number;
  vence: string;
  estado: EstadoCobro;
  pagadoEl: string | null;
}

/** Suma meses a una fecha AAAA-MM-DD; si el día no existe en el mes de destino, usa el último. */
export function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const total = a * 12 + (m - 1) + meses;
  const anio = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${anio}-${String(mes).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
}

export interface CobroNuevo {
  concepto: string;
  origen: OrigenCobro;
  moneda: Moneda;
  monto: number;
  vence: string;
}

/**
 * Plan de cobros de una propuesta aceptada: cada pago único vence al inicio; cada mensualidad, un cobro por mes
 * desde el inicio. El fee de éxito no se agenda: se cobra cuando la ronda cierra (ver feeExito).
 */
export function planDeCobros(items: ItemPropuesta[], inicio: string): { cobros: CobroNuevo[]; feeExitoPct: number | null } {
  const cobros: CobroNuevo[] = [];
  let feeExitoPct: number | null = null;
  for (const it of items) {
    if (it.modalidad === "unico" && (it.montoUf ?? 0) > 0) {
      cobros.push({ concepto: it.descripcion, origen: "unico", moneda: "UF", monto: it.montoUf!, vence: inicio });
    } else if (it.modalidad === "mensual" && (it.montoUf ?? 0) > 0) {
      const n = it.meses ?? 1;
      for (let i = 0; i < n; i++) {
        cobros.push({ concepto: `${it.descripcion} (mes ${i + 1} de ${n})`, origen: "mensual", moneda: "UF", monto: it.montoUf!, vence: sumarMeses(inicio, i) });
      }
    } else if (it.modalidad === "exito" && it.pctExito !== null) {
      feeExitoPct = (feeExitoPct ?? 0) + it.pctExito;
    }
  }
  return { cobros, feeExitoPct };
}

/** Un cobro sin pagar cuya fecha ya pasó está vencido. */
export function estadoCobroVisible(c: Pick<CobroBase, "estado" | "vence">, hoy: string): EstadoCobro | "vencido" {
  if ((c.estado === "pendiente" || c.estado === "facturado") && c.vence < hoy) return "vencido";
  return c.estado;
}

export interface ResumenMoneda {
  porFacturar: number;
  porPagar: number;
  vencido: number;
  cobradoMes: number;
  proximos30: number;
}

/** Totales por moneda: lo por facturar, lo facturado sin pagar, lo vencido, lo cobrado este mes y lo que vence en 30 días. */
export function resumenCobranza(cobros: CobroBase[], hoy: string): Partial<Record<Moneda, ResumenMoneda>> {
  const r: Partial<Record<Moneda, ResumenMoneda>> = {};
  const en30 = new Date(`${hoy}T12:00:00Z`);
  en30.setUTCDate(en30.getUTCDate() + 30);
  const limite = en30.toISOString().slice(0, 10);
  for (const c of cobros) {
    if (c.estado === "anulado") continue;
    const x = (r[c.moneda] ??= { porFacturar: 0, porPagar: 0, vencido: 0, cobradoMes: 0, proximos30: 0 });
    if (c.estado === "pendiente") x.porFacturar += c.monto;
    if (c.estado === "facturado") x.porPagar += c.monto;
    if (estadoCobroVisible(c, hoy) === "vencido") x.vencido += c.monto;
    if (c.estado === "pagado" && c.pagadoEl?.slice(0, 7) === hoy.slice(0, 7)) x.cobradoMes += c.monto;
    if ((c.estado === "pendiente" || c.estado === "facturado") && c.vence >= hoy && c.vence <= limite) x.proximos30 += c.monto;
  }
  return r;
}

/** Fee de éxito sobre lo cerrado en la ronda, menos lo que ya se cobró por éxito en el mismo encargo. */
export function feeExito(cerrado: number, pct: number, yaCobrado: number) {
  const total = Math.round(cerrado * pct) / 100;
  return { total, yaCobrado, pendiente: Math.max(0, Math.round((total - yaCobrado) * 100) / 100) };
}

export const formatoMoneda = (n: number, moneda: Moneda | string) =>
  moneda === "CLP"
    ? `$${Math.round(n).toLocaleString("es-CL")}`
    : moneda === "USD"
      ? `US$${n.toLocaleString("es-CL", { maximumFractionDigits: 2 })}`
      : `${n.toLocaleString("es-CL", { maximumFractionDigits: 2 })} UF`;

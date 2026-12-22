import type { ItemPropuesta } from "./propuestas";

// ---------------------------------------------------------------------------
// Liquidaciones: a quién le toca cada peso cobrado en un encargo
//
// Cada encargo tiene un equipo (uno o dos consultores y, si corresponde, quién trajo al cliente) y varios ítems de cobro,
// cada uno con su reparto. Se reparte el neto sin IVA efectivamente pagado, en pesos enteros; la empresa absorbe el
// redondeo, así el reparto siempre suma lo cobrado. Puro: lo usan el servidor y la vista previa del formulario.
//
// Los valores de los ítems frecuentes viven en la base (erp_config.config.reparto.valoresItem): el repositorio es público.
// ---------------------------------------------------------------------------

export const FORMAS = ["unico", "cuotas", "mensual", "exito"] as const;
export type FormaItem = (typeof FORMAS)[number];
export const NOMBRE_FORMA: Record<FormaItem, string> = { unico: "Una vez", cuotas: "En cuotas", mensual: "Mensual", exito: "Comisión de éxito" };

export const PCT_CONSULTORES = 70;
export const PCT_REFERIDOR = 10;
export const FEE_EXITO = 8;
/** Parte del primer consultor cuando son dos. */
export const DIVISIONES = [90, 80, 70, 60, 50, 40, 30, 20, 10] as const;

export interface PlantillaItem {
  id: string;
  nombre: string;
  forma: FormaItem;
  cuotas: number | null;
  descuentaExito: boolean;
}
export const PLANTILLAS_ITEM: PlantillaItem[] = [
  { id: "evaluacion", nombre: "Evaluación / diagnóstico", forma: "cuotas", cuotas: 2, descuentaExito: true },
  { id: "fee_mensual", nombre: "Fee mensual", forma: "mensual", cuotas: null, descuentaExito: true },
  { id: "exito", nombre: "Comisión de éxito", forma: "exito", cuotas: null, descuentaExito: false },
  { id: "tablero_implementacion", nombre: "Tablero, implementación", forma: "unico", cuotas: null, descuentaExito: false },
  { id: "tablero_mensualidad", nombre: "Tablero, mensualidad", forma: "mensual", cuotas: null, descuentaExito: false },
];

/** Equipo del encargo: ids de participantes. */
export interface Acuerdo {
  consultorA: string;
  consultorB: string | null;
  referidor: string | null;
}

export interface DatosItem {
  nombre: string;
  forma: FormaItem;
  moneda: "UF" | "CLP";
  /** Total del ítem, o valor de cada mes. Null en éxito. */
  valor: number | null;
  cuotas: number | null;
  inicio: string | null;
  /** Solo mensual: meses pactados; null = hasta que se cierre. */
  meses: number | null;
  feePct: number | null;
  descuentaExito: boolean;
  pctConsultores: number;
  pctReferidor: number;
  /** Null = los consultores del encargo. */
  consultorA: string | null;
  consultorB: string | null;
  /** Parte del primer consultor, sean los del encargo o los propios del ítem. */
  pctConsultorA: number | null;
}

export interface Item extends DatosItem {
  id: string;
  encargoId: string;
  activo: boolean;
}

export type RolLiquidacion = "consultor" | "referidor" | "empresa";

export interface LineaLiquidacion {
  rol: RolLiquidacion;
  participanteId: string | null;
  pct: number;
  monto: number;
}

export interface Liquidacion extends LineaLiquidacion {
  id: string;
  /** Nombre al momento del pago. */
  beneficiario: string | null;
  estado: "pendiente" | "pagado";
  fechaPago: string | null;
}

export interface Pago {
  id: string;
  encargoId: string;
  itemId: string;
  cobroId: string | null;
  fecha: string;
  montoBase: number | null;
  montoOrigen: number | null;
  ufValor: number | null;
  montoNeto: number;
  descuento: number;
  nota: string | null;
  liquidaciones: Liquidacion[];
}

export interface DatosReparto extends Acuerdo {
  pctConsultores: number;
  pctReferidor: number;
  pctConsultorA: number;
}

const dosDecimales = (n: number) => Math.round(n * 100) / 100;

export function repartirPago(montoNeto: number, d: DatosReparto): LineaLiquidacion[] {
  const neto = Math.round(montoNeto);
  const totalConsultores = Math.round((neto * d.pctConsultores) / 100);
  const pctA = d.consultorB ? d.pctConsultorA : 100;
  const montoA = Math.round((totalConsultores * pctA) / 100);
  const lineas: LineaLiquidacion[] = [
    { rol: "consultor", participanteId: d.consultorA, pct: dosDecimales((d.pctConsultores * pctA) / 100), monto: montoA },
  ];
  if (d.consultorB) {
    lineas.push({ rol: "consultor", participanteId: d.consultorB, pct: dosDecimales((d.pctConsultores * (100 - pctA)) / 100), monto: totalConsultores - montoA });
  }
  const conReferidor = Boolean(d.referidor) && d.pctReferidor > 0;
  const montoReferidor = conReferidor ? Math.min(Math.round((neto * d.pctReferidor) / 100), neto - totalConsultores) : 0;
  if (conReferidor) lineas.push({ rol: "referidor", participanteId: d.referidor, pct: d.pctReferidor, monto: montoReferidor });
  lineas.push({
    rol: "empresa",
    participanteId: null,
    pct: dosDecimales(100 - d.pctConsultores - (conReferidor ? d.pctReferidor : 0)),
    monto: neto - totalConsultores - montoReferidor,
  });
  return lineas;
}

/** Junta el equipo del encargo con el reparto del ítem. Null si falta decir cómo se divide entre dos consultores. */
export function datosReparto(a: Acuerdo, i: DatosItem): DatosReparto | null {
  const propios = i.consultorA !== null;
  const consultorA = propios ? i.consultorA! : a.consultorA;
  const consultorB = propios ? i.consultorB : a.consultorB;
  if (consultorB && (i.pctConsultorA === null || i.pctConsultorA >= 100)) return null;
  return { consultorA, consultorB, referidor: a.referidor, pctConsultores: i.pctConsultores, pctReferidor: i.pctReferidor, pctConsultorA: consultorB ? i.pctConsultorA! : 100 };
}

/** Meses que ya se deben, contando el mes en curso. */
export function mesesDebidos(inicio: string, hoy: string): number {
  const [ai, mi] = inicio.split("-").map(Number);
  const [ah, mh] = hoy.split("-").map(Number);
  return Math.max(0, (ah - ai) * 12 + (mh - mi) + 1);
}

/** Lo que falta por cobrar, en la moneda del ítem. Null en éxito. Un ítem mensual cerrado no acumula. */
export function pendienteItem(i: Item, pagos: Pago[], hoy: string): number | null {
  if (i.forma === "exito" || i.valor === null) return null;
  const pagado = pagos.filter((p) => p.itemId === i.id).reduce((s, p) => s + (p.montoOrigen ?? 0), 0);
  if (i.forma !== "mensual") return Math.max(0, dosDecimales(i.valor - pagado));
  if (!i.activo || !i.inicio) return 0;
  const meses = Math.min(mesesDebidos(i.inicio, hoy), i.meses ?? Infinity);
  return Math.max(0, dosDecimales(meses * i.valor - pagado));
}

/** Pesos ya pagados por ítems que se descuentan y que aún no se rebajan de una comisión de éxito. */
export function saldoPorDescontar(items: Item[], pagos: Pago[]): number {
  const descontables = new Set(items.filter((i) => i.descuentaExito).map((i) => i.id));
  const pagado = pagos.filter((p) => descontables.has(p.itemId)).reduce((s, p) => s + p.montoNeto, 0);
  return Math.max(0, pagado - pagos.reduce((s, p) => s + p.descuento, 0));
}

export function calcularExito(base: number, feePct: number, saldo: number) {
  const fee = Math.round((base * feePct) / 100);
  const descuento = Math.min(fee, Math.round(saldo));
  return { fee, descuento, neto: fee - descuento };
}

/**
 * Comisión por agendar sobre lo cerrado en la ronda: solo la parte cerrada que aún no se ha pagado como éxito, menos lo
 * pagado por ítems que se descuentan. `agendado` indica que ya hay un cobro de éxito abierto.
 */
export function exitoPorAgendar(cerrado: number, item: Item, items: Item[], pagos: Pago[], cobros: { itemId: string | null; origen: string; estado: string }[]) {
  const base = Math.max(0, cerrado - pagos.reduce((s, p) => s + (p.montoBase ?? 0), 0));
  const agendado = cobros.some((c) => c.itemId === item.id && c.origen === "exito" && (c.estado === "pendiente" || c.estado === "facturado"));
  return { base, agendado, ...calcularExito(base, item.feePct ?? 0, saldoPorDescontar(items, pagos)) };
}

export interface CuentaPago {
  neto: number;
  descuento: number;
  /** Comisión antes del descuento; null si no es éxito. */
  fee: number | null;
}

/** Pesos que se reparten por un pago: en éxito, `monto` es lo levantado; en los demás, lo pagado en la moneda del ítem. */
export function cuentaPago(i: Item, monto: number, ufValor: number | null, saldo: number): CuentaPago {
  if (i.forma === "exito") return calcularExito(monto, i.feePct ?? 0, saldo);
  return { neto: Math.round(i.moneda === "UF" ? monto * (ufValor ?? 0) : monto), descuento: 0, fee: null };
}

/** Qué está mal en un ítem, o null si se puede guardar. */
export function errorItem(i: DatosItem, a: Acuerdo | null): string | null {
  if (i.forma === "exito" ? !(i.feePct && i.feePct > 0 && i.feePct <= 100) : !(i.valor && i.valor > 0)) {
    return i.forma === "exito" ? "La comisión debe estar entre 0 y 100%." : "El valor debe ser mayor que cero.";
  }
  if (i.forma === "cuotas" && !(i.cuotas && i.cuotas >= 2 && i.cuotas <= 60)) return "Las cuotas van entre 2 y 60.";
  if (i.forma === "mensual" && !i.inicio) return "Falta desde qué fecha se cobra la mensualidad.";
  if (i.pctConsultores + i.pctReferidor > 100) return "Consultores y quien trajo al cliente no pueden sumar más de 100%.";
  if (i.consultorA && i.consultorA === i.consultorB) return "Los dos consultores no pueden ser la misma persona.";
  if (a && !datosReparto(a, i)) return "Elige cómo se divide este ítem entre los dos consultores.";
  return null;
}

/** Deja en null lo que no corresponde a la forma de cobro. */
export function limpiarItem(i: DatosItem): DatosItem {
  const exito = i.forma === "exito";
  const mensual = i.forma === "mensual";
  return {
    ...i,
    moneda: exito ? "CLP" : i.moneda,
    valor: exito ? null : i.valor,
    cuotas: i.forma === "cuotas" ? i.cuotas : null,
    inicio: mensual ? i.inicio : null,
    meses: mensual ? i.meses : null,
    feePct: exito ? i.feePct : null,
    descuentaExito: exito ? false : i.descuentaExito,
    pctReferidor: exito ? 0 : i.pctReferidor,
    consultorB: i.consultorA ? i.consultorB : null,
    pctConsultorA: i.consultorA && !i.consultorB ? null : i.pctConsultorA,
  };
}

/** Ítem de cobro para una línea de una propuesta aceptada, con el reparto por defecto. Null si no tiene monto. */
export function itemDePropuesta(p: ItemPropuesta, inicio: string): DatosItem | null {
  const exito = p.modalidad === "exito";
  if (exito ? !((p.pctExito ?? 0) > 0) : !((p.montoUf ?? 0) > 0)) return null;
  return limpiarItem({
    nombre: p.descripcion.slice(0, 300),
    forma: p.modalidad,
    moneda: "UF",
    valor: p.montoUf,
    cuotas: null,
    inicio,
    meses: p.meses ?? 1,
    feePct: p.pctExito,
    descuentaExito: false,
    pctConsultores: PCT_CONSULTORES,
    pctReferidor: PCT_REFERIDOR,
    consultorA: null,
    consultorB: null,
    pctConsultorA: null,
  });
}

export interface SaldoPersona {
  id: string;
  nombre: string;
  pendiente: number;
  pagado: number;
}

/** Totales de todos los pagos: cobrado, fondo de la empresa y saldo de cada persona. */
export function resumenLiquidaciones(pagos: Pago[], nombres: Map<string, string>) {
  const personas = new Map<string, SaldoPersona>();
  let cobrado = 0;
  let empresa = 0;
  for (const p of pagos) {
    cobrado += p.montoNeto;
    for (const l of p.liquidaciones) {
      if (!l.participanteId) {
        empresa += l.monto;
        continue;
      }
      const x = personas.get(l.participanteId) ?? { id: l.participanteId, nombre: nombres.get(l.participanteId) ?? l.beneficiario ?? "—", pendiente: 0, pagado: 0 };
      x[l.estado] += l.monto;
      personas.set(l.participanteId, x);
    }
  }
  const lista = [...personas.values()].sort((a, b) => b.pendiente - a.pendiente || a.nombre.localeCompare(b.nombre, "es"));
  return { cobrado, empresa, porPagar: lista.reduce((s, x) => s + x.pendiente, 0), pagado: lista.reduce((s, x) => s + x.pagado, 0), personas: lista };
}

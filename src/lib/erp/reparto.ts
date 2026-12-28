import { z } from "zod";
import type { Moneda, OrigenCobro, EstadoCobro } from "./cobranza";

// ---------------------------------------------------------------------------
// Reparto de ingresos entre socios, empresa y terceros
//
// Sigue la mesa comercial fundacional: de cada cobro, después de descontar los costos externos del encargo,
// la base distribuible se reparte en cuatro destinos: venta (quien trajo el cliente), basal (gastos fijos de la
// empresa), reinversión (fondos retenidos) y ejecución (quien hace el trabajo).
//
// - La comisión de venta se paga en cada cuota de un pago único y solo en la primera mensualidad de un servicio
//   recurrente. En las mensualidades siguientes ese porcentaje se "libera" según la política elegida.
// - Si los costos externos superan lo cobrado, no se reparte nada hasta recuperar el déficit con los cobros siguientes.
// - Los terceros (inversionistas, referidos) pueden llevarse un porcentaje de la base antes del modelo.
//
// Los nombres y porcentajes reales viven en la base (erp_config.config.reparto), no en el código: el repositorio es público.
// ---------------------------------------------------------------------------

export const DESTINOS = ["venta", "basal", "reinversion", "ejecucion"] as const;
export type Destino = (typeof DESTINOS)[number];
export const NOMBRE_DESTINO: Record<Destino, string> = { venta: "Venta", basal: "Basal", reinversion: "Reinversión", ejecucion: "Ejecución" };

export const TIPOS_PARTICIPANTE = ["socio", "inversionista", "otro"] as const;
export type TipoParticipante = (typeof TIPOS_PARTICIPANTE)[number];
export const NOMBRE_TIPO_PARTICIPANTE: Record<TipoParticipante, string> = { socio: "Socio", inversionista: "Inversionista", otro: "Otro" };

export const LIBERADA = ["reinversion", "ejecucion", "mixto"] as const;
export type Liberada = (typeof LIBERADA)[number];
export const NOMBRE_LIBERADA: Record<Liberada, string> = {
  reinversion: "100% a reinversión",
  ejecucion: "100% a ejecución",
  mixto: "50% basal y 50% reinversión",
};

/** Modelos de la mesa comercial: venta / basal / reinversión / ejecución. */
export const MODELOS = {
  A: { nombre: "A · 10/10/0/80", pct: [10, 10, 0, 80] },
  B: { nombre: "B · Equilibrio 10/15/5/70", pct: [10, 15, 5, 70] },
  C: { nombre: "C · Capitalización 10/20/10/60", pct: [10, 20, 10, 60] },
} as const;

const pct = z.number().min(0).max(100);

export const participanteSchema = z.object({
  id: z.string().min(1).max(60),
  nombre: z.string().trim().min(1).max(120),
  tipo: z.enum(TIPOS_PARTICIPANTE),
  /** Participación en la propiedad de la empresa: solo referencia para ver a quién corresponde lo retenido. */
  propiedadPct: pct,
});
export type Participante = z.infer<typeof participanteSchema>;

const parteSchema = z.object({ participanteId: z.string().min(1).max(60), pct });
export type Parte = z.infer<typeof parteSchema>;

export const asignacionSchema = z.object({
  /** Quién trajo la venta y en qué proporción (suma hasta 100). */
  venta: z.array(parteSchema).max(50),
  /** Quién ejecuta y en qué proporción (suma hasta 100). */
  ejecucion: z.array(parteSchema).max(50),
  /** Porcentaje de la base distribuible que se llevan terceros antes del modelo (inversionistas, referidos). */
  terceros: z.array(parteSchema).max(50),
  /** Costos externos del encargo (proveedores), en la moneda indicada. Se descuentan antes de repartir. */
  costoExterno: z.number().min(0).max(1e12),
  monedaCosto: z.enum(["UF", "CLP", "USD"]),
  /** true: todo lo que deja el encargo queda como basal de la empresa (sin venta ni ejecución para personas). */
  todoBasal: z.boolean().default(false),
});
export type Asignacion = z.infer<typeof asignacionSchema>;

export const configRepartoSchema = z.object({
  /** venta / basal / reinversión / ejecución, deben sumar 100. */
  modelo: z.tuple([pct, pct, pct, pct]).refine((m) => Math.abs(m[0] + m[1] + m[2] + m[3] - 100) < 1e-6, "El modelo debe sumar 100%"),
  liberada: z.enum(LIBERADA),
  /** true: el fee de éxito paga comisión de venta como un pago único. false: se reparte como una mensualidad posterior. */
  exitoConVenta: z.boolean(),
  participantes: z.array(participanteSchema).max(100),
  encargos: z.record(z.string(), asignacionSchema),
  sueldos: z.object({
    /** Gastos fijos de la empresa sin contar a los socios, en pesos al mes. */
    gastosFijosClp: z.number().min(0).max(1e11),
    /** Sueldo bruto mensual que se quiere pagar a cada socio, en pesos. 0 = solo mostrar el máximo posible. */
    sueldoBrutoClp: z.number().min(0).max(1e10),
    /** Retención de la boleta de honorarios. */
    retencionPct: z.number().min(0).max(50),
    /** Valor de la UF para pasar a pesos. null = usar el de la calculadora o, si tampoco está, el del día. */
    valorUfClp: z.number().positive().max(1e6).nullable(),
  }),
  /** Valor en UF de los ítems de cobro frecuentes (ver PLANTILLAS_ITEM en liquidaciones.ts). */
  valoresItem: z.record(z.string().max(60), z.number().positive().max(1e6)),
});
export type ConfigReparto = z.infer<typeof configRepartoSchema>;

export const CONFIG_REPARTO_DEFECTO: ConfigReparto = {
  modelo: [...MODELOS.B.pct],
  liberada: "reinversion",
  exitoConVenta: true,
  participantes: [],
  encargos: {},
  sueldos: { gastosFijosClp: 0, sueldoBrutoClp: 0, retencionPct: 16, valorUfClp: null },
  valoresItem: {},
};

export const ASIGNACION_VACIA: Asignacion = { venta: [], ejecucion: [], terceros: [], costoExterno: 0, monedaCosto: "UF", todoBasal: false };

/** Lee la configuración guardada; lo que no sea válido vuelve al valor por defecto. */
export function normalizarConfigReparto(raw: unknown): ConfigReparto {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const forma = configRepartoSchema.shape;
  const campo = <K extends "modelo" | "liberada" | "exitoConVenta" | "sueldos" | "valoresItem">(k: K): ConfigReparto[K] => {
    const v = forma[k].safeParse(r[k]);
    return (v.success ? v.data : CONFIG_REPARTO_DEFECTO[k]) as ConfigReparto[K];
  };
  const participantes = (Array.isArray(r.participantes) ? r.participantes : [])
    .map((p) => participanteSchema.safeParse(p))
    .filter((p) => p.success)
    .map((p) => p.data);
  const encargos: Record<string, Asignacion> = {};
  if (r.encargos && typeof r.encargos === "object") {
    for (const [id, a] of Object.entries(r.encargos as Record<string, unknown>)) {
      const v = asignacionSchema.safeParse(a);
      if (v.success) encargos[id] = v.data;
    }
  }
  return { modelo: campo("modelo"), liberada: campo("liberada"), exitoConVenta: campo("exitoConVenta"), participantes, encargos, sueldos: campo("sueldos"), valoresItem: campo("valoresItem") };
}

/** Porcentajes de un cobro sin comisión de venta: el 10% de venta se mueve según la política. */
export function modeloLiberado(modelo: readonly number[], liberada: Liberada): [number, number, number, number] {
  const [v, b, r, e] = modelo;
  if (liberada === "ejecucion") return [0, b, r, e + v];
  if (liberada === "mixto") return [0, b + v / 2, r + v / 2, e];
  return [0, b, r + v, e];
}

export const sumaPct = (partes: Parte[]) => partes.reduce((s, p) => s + p.pct, 0);

/** Qué falta en una asignación: proporciones que no suman 100 o terceros que se llevan todo. */
export function avisosAsignacion(a: Asignacion | undefined): string[] {
  if (!a) return ["Falta decir quién trajo la venta y quién ejecuta."];
  if (a.todoBasal) return sumaPct(a.terceros) > 100 ? [`Los terceros suman ${fmtPct(sumaPct(a.terceros))}, más que la base.`] : [];
  const av: string[] = [];
  const v = sumaPct(a.venta), e = sumaPct(a.ejecucion), t = sumaPct(a.terceros);
  if (Math.abs(v - 100) > 1e-6) av.push(`La venta suma ${fmtPct(v)}; lo que falta queda sin asignar.`);
  if (Math.abs(e - 100) > 1e-6) av.push(`La ejecución suma ${fmtPct(e)}; lo que falta queda sin asignar.`);
  if (t > 100) av.push(`Los terceros suman ${fmtPct(t)}, más que la base.`);
  return av;
}
const fmtPct = (n: number) => `${n.toLocaleString("es-CL", { maximumFractionDigits: 2 })}%`;

export interface CobroReparto {
  id: string;
  encargoId: string;
  concepto: string;
  origen: OrigenCobro;
  moneda: Moneda;
  monto: number;
  vence: string;
  estado: EstadoCobro;
  pagadoEl: string | null;
}

export interface LineaReparto {
  cobro: CobroReparto;
  /** Costo externo descontado de este cobro. */
  costo: number;
  base: number;
  /** venta / basal / reinversión / ejecución usados en este cobro. */
  pct: [number, number, number, number];
  destinos: Record<Destino, number>;
  terceros: number;
  /** Monto por participante (venta + ejecución + terceros). */
  porParticipante: Record<string, number>;
  /** Venta o ejecución sin dueño porque la asignación no suma 100. */
  sinAsignar: number;
}

export interface TotalesMoneda {
  ingreso: number;
  costo: number;
  base: number;
  destinos: Record<Destino, number>;
  terceros: number;
  sinAsignar: number;
  porParticipante: Record<string, number>;
  /** Costo externo que aún no se recupera con cobros. */
  deficit: number;
}

const ceroDestinos = (): Record<Destino, number> => ({ venta: 0, basal: 0, reinversion: 0, ejecucion: 0 });
export const totalesVacios = (): TotalesMoneda => ({ ingreso: 0, costo: 0, base: 0, destinos: ceroDestinos(), terceros: 0, sinAsignar: 0, porParticipante: {}, deficit: 0 });

const sumar = (m: Record<string, number>, k: string, v: number) => {
  if (v) m[k] = (m[k] ?? 0) + v;
};

/**
 * Reparte los cobros de un encargo, en orden. El costo externo se descuenta de los primeros cobros en su moneda.
 * Con `soloPagados`, considera solo lo cobrado (en orden de pago); si no, todo lo no anulado (en orden de vencimiento).
 */
export function repartirEncargo(cobros: CobroReparto[], a: Asignacion | undefined, cfg: Pick<ConfigReparto, "modelo" | "liberada" | "exitoConVenta">, soloPagados: boolean) {
  const asig = a ?? ASIGNACION_VACIA;
  const vigentes = cobros.filter((c) => c.estado !== "anulado");
  // La primera mensualidad se define por el contrato (vencimiento), cobrada o no.
  const primeraMensual = [...vigentes].filter((c) => c.origen === "mensual").sort((x, y) => x.vence.localeCompare(y.vence) || x.id.localeCompare(y.id))[0]?.id;
  const orden = (soloPagados ? vigentes.filter((c) => c.estado === "pagado") : vigentes).sort((x, y) => {
    const fx = soloPagados ? (x.pagadoEl ?? x.vence) : x.vence;
    const fy = soloPagados ? (y.pagadoEl ?? y.vence) : y.vence;
    return fx.localeCompare(fy) || x.id.localeCompare(y.id);
  });
  const liberado = modeloLiberado(cfg.modelo, cfg.liberada);
  const conVenta = [...cfg.modelo] as [number, number, number, number];
  const pendiente: Partial<Record<Moneda, number>> = { [asig.monedaCosto]: asig.costoExterno };
  const pctTerceros = Math.min(100, sumaPct(asig.terceros));
  const lineas: LineaReparto[] = orden.map((c) => {
    const debe = pendiente[c.moneda] ?? 0;
    const costo = Math.min(debe, c.monto);
    pendiente[c.moneda] = debe - costo;
    const base = c.monto - costo;
    const pagaVenta = c.origen === "mensual" ? c.id === primeraMensual : c.origen === "exito" ? cfg.exitoConVenta : true;
    const p: [number, number, number, number] = asig.todoBasal ? [0, 100, 0, 0] : pagaVenta ? conVenta : liberado;
    const terceros = (base * pctTerceros) / 100;
    const resto = base - terceros;
    const destinos = { venta: (resto * p[0]) / 100, basal: (resto * p[1]) / 100, reinversion: (resto * p[2]) / 100, ejecucion: (resto * p[3]) / 100 };
    const porParticipante: Record<string, number> = {};
    const factorTerceros = pctTerceros ? pctTerceros / sumaPct(asig.terceros) : 0;
    for (const t of asig.terceros) sumar(porParticipante, t.participanteId, (base * t.pct * factorTerceros) / 100);
    let asignado = 0;
    for (const [lista, monto] of [[asig.venta, destinos.venta], [asig.ejecucion, destinos.ejecucion]] as const) {
      const total = sumaPct(lista);
      const factor = total > 100 ? 100 / total : 1; // si alguien carga más de 100, se prorratea
      for (const x of lista) {
        const v = (monto * x.pct * factor) / 100;
        sumar(porParticipante, x.participanteId, v);
        asignado += v;
      }
    }
    const sinAsignar = destinos.venta + destinos.ejecucion - asignado;
    return { cobro: c, costo, base, pct: p, destinos, terceros, porParticipante, sinAsignar: Math.abs(sinAsignar) < 1e-9 ? 0 : sinAsignar };
  });
  return { lineas, deficit: pendiente };
}

/** Suma las líneas de reparto por moneda. */
export function totalizar(lineas: LineaReparto[], deficits: Partial<Record<Moneda, number>>[] = []): Partial<Record<Moneda, TotalesMoneda>> {
  const out: Partial<Record<Moneda, TotalesMoneda>> = {};
  for (const l of lineas) {
    const t = (out[l.cobro.moneda] ??= totalesVacios());
    t.ingreso += l.cobro.monto;
    t.costo += l.costo;
    t.base += l.base;
    for (const d of DESTINOS) t.destinos[d] += l.destinos[d];
    t.terceros += l.terceros;
    t.sinAsignar += l.sinAsignar;
    for (const [k, v] of Object.entries(l.porParticipante)) sumar(t.porParticipante, k, v);
  }
  for (const d of deficits)
    for (const [m, v] of Object.entries(d) as [Moneda, number][])
      if (v > 1e-9) (out[m] ??= totalesVacios()).deficit += v;
  return out;
}

/** Lo que corresponde a cada dueño de lo retenido (basal + reinversión), según su propiedad. Solo referencia. */
export function retenidoPorPropiedad(t: TotalesMoneda, participantes: Participante[]): Record<string, number> {
  const retenido = t.destinos.basal + t.destinos.reinversion;
  const out: Record<string, number> = {};
  for (const p of participantes) if (p.propiedadPct > 0) out[p.id] = (retenido * p.propiedadPct) / 100;
  return out;
}

// ---------------------------------------------------------------------------
// ¿Alcanza el basal para un sueldo fijo de los socios?
//
// El basal es caja de la empresa: primero paga los gastos fijos. Lo que sobra es lo máximo que se podría pagar como
// sueldo fijo a los socios sin desfinanciar la empresa. El sueldo se paga con boleta de honorarios: el líquido es el
// bruto menos la retención, que la empresa entera al SII.
// ---------------------------------------------------------------------------

export interface MesSueldo {
  mes: string; // AAAA-MM
  basalClp: number;
  gastosFijosClp: number;
  /** Basal menos gastos fijos (negativo si no alcanza). */
  disponibleClp: number;
  /** Sueldo bruto máximo por socio con lo disponible (0 si no alcanza). */
  brutoPosibleClp: number;
  liquidoPosibleClp: number;
  /** Lo que falta (o sobra, si es negativo) para pagar el sueldo buscado a todos los socios. */
  faltaClp: number;
}

export const liquidoHonorarios = (bruto: number, retencionPct: number) => bruto * (1 - retencionPct / 100);

/** Los próximos `n` meses (AAAA-MM) desde el mes de `hoy`. */
export function mesesDesde(hoy: string, n: number): string[] {
  const [a, m] = hoy.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const t = a * 12 + (m - 1) + i;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  });
}

/** Pasa un monto a pesos; null si la moneda no se puede convertir (USD, o UF sin valor). */
export function aClp(monto: number, moneda: Moneda, valorUf: number | null): number | null {
  if (moneda === "CLP") return monto;
  if (moneda === "UF" && valorUf) return monto * valorUf;
  return null;
}

/**
 * Basal del mes (por vencimiento del cobro) frente a gastos fijos y al sueldo buscado.
 * `socios` es la cantidad de socios que recibirían sueldo.
 */
export function coberturaSueldos(lineas: LineaReparto[], meses: string[], s: ConfigReparto["sueldos"], valorUf: number | null, socios: number) {
  const basal: Record<string, number> = {};
  let sinConvertir = 0;
  const variable: Record<string, Record<string, number>> = {}; // mes -> participante -> CLP
  for (const l of lineas) {
    const mes = l.cobro.vence.slice(0, 7);
    if (!meses.includes(mes)) continue;
    const b = aClp(l.destinos.basal, l.cobro.moneda, valorUf);
    if (b === null) {
      sinConvertir += 1;
      continue;
    }
    basal[mes] = (basal[mes] ?? 0) + b;
    for (const [k, v] of Object.entries(l.porParticipante)) {
      const c = aClp(v, l.cobro.moneda, valorUf) ?? 0;
      ((variable[mes] ??= {})[k] = (variable[mes][k] ?? 0) + c);
    }
  }
  const filas: MesSueldo[] = meses.map((mes) => {
    const b = basal[mes] ?? 0;
    const disponible = b - s.gastosFijosClp;
    const bruto = socios > 0 ? Math.max(0, disponible) / socios : 0;
    return {
      mes,
      basalClp: b,
      gastosFijosClp: s.gastosFijosClp,
      disponibleClp: disponible,
      brutoPosibleClp: bruto,
      liquidoPosibleClp: liquidoHonorarios(bruto, s.retencionPct),
      faltaClp: s.gastosFijosClp + s.sueldoBrutoClp * socios - b,
    };
  });
  const n = filas.length || 1;
  const promedioBasal = filas.reduce((x, f) => x + f.basalClp, 0) / n;
  const brutoPromedio = socios > 0 ? Math.max(0, promedioBasal - s.gastosFijosClp) / socios : 0;
  return {
    filas,
    variable,
    sinConvertir,
    promedioBasalClp: promedioBasal,
    brutoPromedioClp: brutoPromedio,
    liquidoPromedioClp: liquidoHonorarios(brutoPromedio, s.retencionPct),
    mesesCubiertos: filas.filter((f) => f.faltaClp <= 1e-6).length,
  };
}

/** Base distribuible mensual (cobros menos costos externos) que se necesita para que el basal pague gastos y sueldos. */
export function baseNecesariaClp(basalPct: number, gastosFijosClp: number, sueldoBrutoClp: number, socios: number): number | null {
  return basalPct > 0 ? ((gastosFijosClp + sueldoBrutoClp * socios) * 100) / basalPct : null;
}

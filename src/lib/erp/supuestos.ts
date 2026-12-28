import { z } from "zod";
import { calcularExito, FORMAS, PCT_CONSULTORES, PCT_REFERIDOR, repartirPago, type Acuerdo, type Item } from "./liquidaciones";
import { mesesDesde } from "./reparto";

// ---------------------------------------------------------------------------
// Supuestos: ingresos, gastos y repartos proyectados de un proyecto, mes a mes
//
// Usa las mismas reglas de reparto que los pagos reales (liquidaciones.ts), pero no toca cobros ni liquidaciones.
// Los gastos salen de la parte de la empresa, salvo que se marque que se descuentan antes de repartir: así se pueden
// comparar las dos formas. Montos sin IVA. Puro: lo usan el servidor y el editor.
// ---------------------------------------------------------------------------

export const MESES_MAX = 60;
const persona = z.string().min(1).max(60).nullable();
const pct = z.number().min(0).max(100);
const mes = z.number().int().min(1).max(MESES_MAX);
const comun = {
  id: z.string().min(1).max(60),
  nombre: z.string().trim().min(1).max(300),
  moneda: z.enum(["UF", "CLP"]),
  /** Mes del período en que se cobra o se paga por primera vez (1 = el primero). */
  mes,
  /** Solo mensual: por cuántos meses; null = hasta el final del período. */
  meses: mes.nullable(),
};

export const ingresoSchema = z
  .object({
    ...comun,
    forma: z.enum(FORMAS),
    /** Total, o valor de cada mes. En éxito, lo que se espera levantar o cobrar. */
    valor: z.number().min(0).max(1e13),
    cuotas: z.number().int().min(2).max(60),
    feePct: pct,
    /** Lo pagado por este ingreso se rebaja de la comisión de éxito. */
    descuentaExito: z.boolean(),
    pctConsultores: pct,
    pctReferidor: pct,
    /** Null = los consultores del proyecto. */
    consultorA: persona,
    consultorB: persona,
    /** Parte del primer consultor cuando son dos. */
    division: z.number().int().min(0).max(100),
  })
  .refine((i) => i.forma === "exito" || i.pctConsultores + i.pctReferidor <= 100, "Consultores y quien trajo al cliente no pueden sumar más de 100%.")
  .refine((i) => !i.consultorA || i.consultorA !== i.consultorB, "Los dos consultores no pueden ser la misma persona.");
export type Ingreso = z.infer<typeof ingresoSchema>;

export const gastoSchema = z.object({
  ...comun,
  forma: z.enum(["unico", "mensual"]),
  valor: z.number().min(0).max(1e13),
  /** true: se descuenta de lo cobrado antes de repartir. false: lo paga la empresa con su parte. */
  antesDeRepartir: z.boolean(),
});
export type Gasto = z.infer<typeof gastoSchema>;

export const datosSupuestoSchema = z.object({
  /** Primer mes, AAAA-MM. */
  inicio: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),
  meses: mes,
  /** Valor de la UF fijado a mano; null = el del día. */
  uf: z.number().positive().max(1e6).nullable(),
  equipo: z
    .object({ consultorA: persona, consultorB: persona, referidor: persona })
    .refine((e) => !e.consultorB || (e.consultorA && e.consultorA !== e.consultorB), "Revisa los consultores del proyecto."),
  ingresos: z.array(ingresoSchema).max(100),
  gastos: z.array(gastoSchema).max(100),
});
export type DatosSupuesto = z.infer<typeof datosSupuestoSchema>;

export interface Supuesto {
  id: string;
  encargoId: string | null;
  /** Nombre del proyecto cuando todavía no es un encargo. */
  proyecto: string | null;
  nombre: string;
  datos: DatosSupuesto;
}
export type NuevoSupuesto = Omit<Supuesto, "id">;

export const INGRESO_BASE: Omit<Ingreso, "id" | "nombre"> = {
  forma: "unico",
  moneda: "UF",
  valor: 0,
  mes: 1,
  meses: null,
  cuotas: 2,
  feePct: 0,
  descuentaExito: false,
  pctConsultores: PCT_CONSULTORES,
  pctReferidor: PCT_REFERIDOR,
  consultorA: null,
  consultorB: null,
  division: 50,
};

/** Id de la parte de los consultores cuando el proyecto aún no tiene equipo. */
export const SIN_ASIGNAR = "";

export interface FilaMes {
  mes: string;
  ingresos: number;
  gastos: number;
  /** Total que se llevan las personas. */
  personas: number;
  /** Ingresos menos gastos menos personas. */
  empresa: number;
  acumulado: number;
}

/** Montos en pesos de cada mes del período; `fuera` es lo que cae después del último mes. */
function calendario(x: { forma: Ingreso["forma"]; valor: number; moneda: "UF" | "CLP"; mes: number; meses: number | null; cuotas?: number }, periodo: number, uf: number) {
  const total = Math.round(x.moneda === "UF" ? x.valor * uf : x.valor);
  const veces = x.forma === "cuotas" ? x.cuotas! : x.forma === "mensual" ? (x.meses ?? Math.max(0, periodo - x.mes + 1)) : 1;
  const montos = new Array<number>(periodo).fill(0);
  let fuera = 0;
  for (let k = 0; k < veces; k++) {
    // Las cuotas suman exactamente el total, aunque no se divida en pesos enteros.
    const monto = x.forma === "cuotas" ? Math.round((total * (k + 1)) / veces) - Math.round((total * k) / veces) : total;
    const i = x.mes - 1 + k;
    if (i < periodo) montos[i] += monto;
    else fuera += monto;
  }
  return { montos, fuera };
}

export function calcularSupuesto(d: DatosSupuesto, ufHoy: number | null) {
  const uf = d.uf ?? ufHoy ?? 0;
  const avisos: string[] = [];
  if (!uf && [...d.ingresos, ...d.gastos].some((x) => x.moneda === "UF" && !("feePct" in x && x.forma === "exito"))) {
    avisos.push("Falta el valor de la UF: los montos en UF cuentan como cero.");
  }
  if (!d.equipo.consultorA && d.ingresos.some((i) => !i.consultorA)) avisos.push("Falta el equipo: la parte de los consultores aparece sin asignar.");

  const planear = <T extends Ingreso | Gasto>(xs: T[]) =>
    xs.map((x) => {
      // Lo que se espera levantar va siempre en pesos.
      const plan = calendario(x.forma === "exito" ? { ...x, moneda: "CLP" } : x, d.meses, uf);
      if (plan.fuera > 0) avisos.push(`"${x.nombre}" sigue después del último mes: esa parte no está sumada.`);
      return { x, montos: plan.montos };
    });
  const planIngresos = planear(d.ingresos);
  // En un mismo mes, el éxito va al final: ya descuenta lo pagado ese mes.
  const orden = [...planIngresos.filter((p) => p.x.forma !== "exito"), ...planIngresos.filter((p) => p.x.forma === "exito")];
  const planGastos = planear(d.gastos);

  const porPersona = new Map<string, number>();
  const porIngreso = new Map<string, number>();
  let porDescontar = 0; // pagado que se rebaja del éxito
  let porRecuperar = 0; // gastos que se descuentan antes de repartir
  let descontado = 0;
  let acumulado = 0;
  const filas: FilaMes[] = mesesDesde(`${d.inicio}-01`, d.meses).map((nombreMes, m) => {
    let ingresos = 0;
    let personas = 0;
    const gastos = planGastos.reduce((s, g) => s + g.montos[m], 0);
    porRecuperar += planGastos.reduce((s, g) => s + (g.x.antesDeRepartir ? g.montos[m] : 0), 0);
    for (const { x: i, montos } of orden) {
      if (!montos[m]) continue;
      const exito = i.forma === "exito";
      const c = exito ? calcularExito(montos[m], i.feePct, porDescontar) : { neto: montos[m], descuento: 0 };
      porDescontar -= c.descuento;
      descontado += c.descuento;
      if (i.descuentaExito && !exito) porDescontar += c.neto;
      ingresos += c.neto;
      porIngreso.set(i.id, (porIngreso.get(i.id) ?? 0) + c.neto);

      const costo = Math.min(porRecuperar, c.neto);
      porRecuperar -= costo;
      const [a, b] = i.consultorA ? [i.consultorA, i.consultorB] : [d.equipo.consultorA, d.equipo.consultorB];
      const lineas = repartirPago(c.neto - costo, {
        consultorA: a ?? SIN_ASIGNAR,
        consultorB: b,
        referidor: d.equipo.referidor,
        pctConsultores: i.pctConsultores,
        pctReferidor: exito ? 0 : i.pctReferidor,
        pctConsultorA: i.division,
      });
      for (const l of lineas) {
        if (l.participanteId === null) continue;
        personas += l.monto;
        porPersona.set(l.participanteId, (porPersona.get(l.participanteId) ?? 0) + l.monto);
      }
    }
    const empresa = ingresos - gastos - personas;
    acumulado += empresa;
    return { mes: nombreMes, ingresos, gastos, personas, empresa, acumulado };
  });
  const sumar = (k: "ingresos" | "gastos" | "personas" | "empresa") => filas.reduce((s, f) => s + f[k], 0);
  if (porRecuperar > 0) avisos.push("Lo cobrado no alcanza para cubrir los gastos que se descuentan antes de repartir: la diferencia la pone la empresa.");
  return {
    filas,
    ingresos: sumar("ingresos"),
    gastos: sumar("gastos"),
    personas: sumar("personas"),
    empresa: sumar("empresa"),
    /** El saldo acumulado más bajo de la empresa y su mes, si llega a ser negativo. */
    minimo: filas.reduce<FilaMes | null>((min, f) => (f.acumulado < (min?.acumulado ?? 0) ? f : min), null),
    porPersona: [...porPersona].map(([id, monto]) => ({ id, monto })).filter((p) => p.monto > 0).sort((a, b) => b.monto - a.monto),
    porIngreso,
    descontado,
    avisos,
  };
}

const indiceMes = (f: string) => Number(f.slice(0, 4)) * 12 + Number(f.slice(5, 7)) - 1;

/** Escenario inicial de un encargo: su equipo y sus ítems abiertos, contados desde el mes en que empieza. */
export function supuestoDeEncargo(encargoInicio: string, acuerdo: Acuerdo | null, items: Item[]): DatosSupuesto {
  const abiertos = items.filter((i) => i.activo);
  const inicio = [encargoInicio, ...abiertos.flatMap((i) => (i.inicio ? [i.inicio] : []))].sort()[0].slice(0, 7);
  const ingresos: Ingreso[] = abiertos.map((i) => ({
    ...INGRESO_BASE,
    id: i.id,
    nombre: i.nombre,
    forma: i.forma,
    moneda: i.moneda,
    valor: i.valor ?? 0,
    mes: Math.min(MESES_MAX, i.inicio ? indiceMes(i.inicio) - indiceMes(inicio) + 1 : 1),
    meses: i.meses === null ? null : Math.min(MESES_MAX, i.meses),
    cuotas: i.cuotas ?? INGRESO_BASE.cuotas,
    feePct: i.feePct ?? 0,
    descuentaExito: i.descuentaExito,
    pctConsultores: i.pctConsultores,
    pctReferidor: i.pctReferidor,
    consultorA: i.consultorA,
    consultorB: i.consultorB,
    division: i.pctConsultorA ?? INGRESO_BASE.division,
  }));
  const ultimo = Math.max(12, ...ingresos.map((i) => i.mes - 1 + (i.forma === "cuotas" ? i.cuotas : i.forma === "mensual" ? (i.meses ?? 1) : 1)));
  return {
    inicio,
    meses: Math.min(MESES_MAX, ultimo),
    uf: null,
    equipo: { consultorA: acuerdo?.consultorA ?? null, consultorB: acuerdo?.consultorB ?? null, referidor: acuerdo?.referidor ?? null },
    ingresos,
    gastos: [],
  };
}

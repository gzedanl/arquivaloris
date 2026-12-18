import { z } from "zod";

// ---------------------------------------------------------------------------
// Calculadora de precios por producto
//
// Cada producto que vende Arquivaloris lo desarrolla un proveedor (AXIS) que cobra por hora, en UF + IVA.
// La calculadora parte de ese costo y dice a cuánto venderlo para tener el margen buscado.
// Las tarifas reales viven en la base (erp_config.config.calculadora), no en el código: el repositorio es público.
// ---------------------------------------------------------------------------

export const productoSchema = z.object({
  id: z.string().min(1).max(60),
  nombre: z.string().trim().min(1).max(120),
  descripcion: z.string().trim().max(500),
  /** Lo que cobra el proveedor por hora de desarrollo, UF netas (sin IVA). */
  tarifaUfHora: z.number().min(0).max(100),
  /** Horas de desarrollo que se estiman para el producto. */
  horas: z.number().min(0).max(100000),
  /** Otros cobros del proveedor por el producto, aparte de las horas (licencias, puesta en marcha), UF netas. */
  otrosUf: z.number().min(0).max(1e6),
  /** Lo que cobra el proveedor al mes por mantenerlo (alojamiento, soporte), UF netas. 0 si no aplica. */
  mensualUf: z.number().min(0).max(1e5),
  /** Margen que se busca sobre el precio de venta. */
  margenPct: z.number().min(0).max(95),
});
export type Producto = z.infer<typeof productoSchema>;

export const configCalculadoraSchema = z.object({
  ivaPct: z.number().min(0).max(50),
  /**
   * true: el IVA que cobra el proveedor se recupera como crédito fiscal, así que el costo es el neto.
   * false: el IVA no se recupera y se suma al costo.
   */
  ivaCredito: z.boolean(),
  /** Valor de la UF en pesos, para mostrar montos en $. null = no mostrar. */
  valorUfClp: z.number().positive().max(1e6).nullable(),
  /** Margen bajo el cual el precio se marca en rojo. */
  margenMinimoPct: z.number().min(0).max(95),
  productos: z.array(productoSchema).max(200),
});
export type ConfigCalculadora = z.infer<typeof configCalculadoraSchema>;

export const CONFIG_CALCULADORA_DEFECTO: ConfigCalculadora = {
  ivaPct: 19,
  ivaCredito: true,
  valorUfClp: null,
  margenMinimoPct: 30,
  productos: [],
};

/** Lee la configuración guardada; lo que no sea válido vuelve al valor por defecto. Los productos inválidos se descartan. */
export function normalizarConfigCalculadora(raw: unknown): ConfigCalculadora {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const forma = configCalculadoraSchema.shape;
  const campo = <K extends Exclude<keyof ConfigCalculadora, "productos">>(k: K): ConfigCalculadora[K] => {
    const v = forma[k].safeParse(r[k]);
    return (v.success ? v.data : CONFIG_CALCULADORA_DEFECTO[k]) as ConfigCalculadora[K];
  };
  const productos = (Array.isArray(r.productos) ? r.productos : [])
    .map((p) => productoSchema.safeParse(p))
    .filter((p) => p.success)
    .map((p) => p.data);
  return {
    ivaPct: campo("ivaPct"),
    ivaCredito: campo("ivaCredito"),
    valorUfClp: campo("valorUfClp"),
    margenMinimoPct: campo("margenMinimoPct"),
    productos,
  };
}

export interface EntradaCalculo {
  tarifaUfHora: number;
  horas: number;
  otrosUf: number;
  mensualUf: number;
  /** Horas propias del equipo de Arquivaloris (venta, levantamiento, acompañamiento). */
  horasPropias: number;
  costoHoraPropiaUf: number;
  margenPct: number;
}

export interface ResultadoCalculo {
  /** Lo que cobra el proveedor por el desarrollo, neto. */
  desarrolloNetoUf: number;
  ivaDesarrolloUf: number;
  /** Lo que se le paga al proveedor, con IVA. */
  pagoProveedorUf: number;
  /** Costo del proveedor que se carga al producto (neto si el IVA es crédito fiscal). */
  costoProveedorUf: number;
  costoPropioUf: number;
  costoUf: number;
  margenPct: number;
  /** Precio de venta neto que da el margen buscado. */
  precioNetoUf: number;
  ivaVentaUf: number;
  precioConIvaUf: number;
  gananciaUf: number;
  /** Veces el costo (precio / costo). */
  recargo: number | null;
  mensual: { costoUf: number; precioNetoUf: number; precioConIvaUf: number; gananciaUf: number } | null;
}

const MARGEN_MAXIMO = 95;
const acotar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0));

/** Precio neto que deja `margenPct` sobre el precio de venta: costo / (1 − margen). */
export function precioPorMargen(costoUf: number, margenPct: number): number {
  const m = acotar(margenPct, 0, MARGEN_MAXIMO) / 100;
  return Math.max(0, costoUf) / (1 - m);
}

/** Margen sobre el precio que deja vender a `precioUf` algo que cuesta `costoUf`. null si el precio es 0. */
export function margenDePrecio(costoUf: number, precioUf: number): number | null {
  if (!(precioUf > 0)) return null;
  return ((precioUf - costoUf) / precioUf) * 100;
}

export function calcular(e: EntradaCalculo, cfg: Pick<ConfigCalculadora, "ivaPct" | "ivaCredito">): ResultadoCalculo {
  const iva = acotar(cfg.ivaPct, 0, 100) / 100;
  const pos = (n: number) => Math.max(0, Number.isFinite(n) ? n : 0);
  const margenPct = acotar(e.margenPct, 0, MARGEN_MAXIMO);

  const desarrolloNetoUf = pos(e.tarifaUfHora) * pos(e.horas) + pos(e.otrosUf);
  const ivaDesarrolloUf = desarrolloNetoUf * iva;
  const pagoProveedorUf = desarrolloNetoUf + ivaDesarrolloUf;
  const costoProveedorUf = cfg.ivaCredito ? desarrolloNetoUf : pagoProveedorUf;
  const costoPropioUf = pos(e.horasPropias) * pos(e.costoHoraPropiaUf);
  const costoUf = costoProveedorUf + costoPropioUf;

  const precioNetoUf = precioPorMargen(costoUf, margenPct);
  const ivaVentaUf = precioNetoUf * iva;

  let mensual: ResultadoCalculo["mensual"] = null;
  if (pos(e.mensualUf) > 0) {
    const costoMes = cfg.ivaCredito ? pos(e.mensualUf) : pos(e.mensualUf) * (1 + iva);
    const precioMes = precioPorMargen(costoMes, margenPct);
    mensual = { costoUf: costoMes, precioNetoUf: precioMes, precioConIvaUf: precioMes * (1 + iva), gananciaUf: precioMes - costoMes };
  }

  return {
    desarrolloNetoUf,
    ivaDesarrolloUf,
    pagoProveedorUf,
    costoProveedorUf,
    costoPropioUf,
    costoUf,
    margenPct,
    precioNetoUf,
    ivaVentaUf,
    precioConIvaUf: precioNetoUf + ivaVentaUf,
    gananciaUf: precioNetoUf - costoUf,
    recargo: costoUf > 0 ? precioNetoUf / costoUf : null,
    mensual,
  };
}

/** Márgenes de referencia para la tabla de escenarios. */
export const MARGENES_ESCENARIO = [30, 40, 50, 60, 70] as const;

export function escenarios(costoUf: number, margenes: readonly number[] = MARGENES_ESCENARIO) {
  return margenes.map((m) => {
    const precioUf = precioPorMargen(costoUf, m);
    return { margenPct: m, precioUf, gananciaUf: precioUf - costoUf, recargo: costoUf > 0 ? precioUf / costoUf : null };
  });
}

export type Semaforo = "verde" | "amarillo" | "rojo";

/** Verde si llega al margen objetivo, amarillo si está entre el mínimo y el objetivo, rojo bajo el mínimo. */
export function semaforoMargen(margenPct: number | null, objetivoPct: number, minimoPct: number): Semaforo {
  if (margenPct === null || margenPct < minimoPct - 1e-9) return "rojo";
  return margenPct >= objetivoPct - 1e-9 ? "verde" : "amarillo";
}

/** Entrada de la calculadora a partir de un producto del catálogo. */
export function entradaDeProducto(p: Producto, costoHoraPropiaUf: number): EntradaCalculo {
  return {
    tarifaUfHora: p.tarifaUfHora,
    horas: p.horas,
    otrosUf: p.otrosUf,
    mensualUf: p.mensualUf,
    horasPropias: 0,
    costoHoraPropiaUf,
    margenPct: p.margenPct,
  };
}

/**
 * Lee un número escrito a la chilena ("1.234,5") o con punto decimal ("0.4"). Si hay coma, los puntos son de miles;
 * si no, un único punto es el decimal. null si está vacío o no es un número.
 */
export function leerNumero(s: string): number | null {
  let t = s.trim().replace(/\s/g, "");
  if (t === "") return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if ((t.match(/\./g) ?? []).length > 1) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

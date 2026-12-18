/**
 * Supuestos del tablero, editables por empresa. Cuando el cliente no registra costos de flete
 * o egresos, el costo de servir y la caja parten de estos supuestos acordados y se afinan mes a mes.
 */
import { z } from "zod";
import { SOPORTES, TIPOS_CLIENTE } from "./tipos";

const monto = z.number().min(0).max(1e13);
const fraccion = z.number().min(0).max(1);
const textoRegla = z.string().trim().min(1).max(120);
const partes = z.array(z.object({ soporte: z.enum(SOPORTES), fraccion })).min(1).max(SOPORTES.length);

/**
 * Supuestos del perfil medio: cómo asignar soporte y tipo de cliente cuando el archivo de ventas no
 * los trae, cómo repartir los contratos que cubren varios soportes y los costos compartidos.
 */
export const supuestosMedioSchema = z.object({
  /** Si el producto o la glosa contiene el texto, la línea es de ese soporte. */
  reglasSoporte: z.array(z.object({ texto: textoRegla, soporte: z.enum(SOPORTES) })).max(100),
  /** Si el código, el RUT o el nombre del cliente contiene el texto, el cliente es de ese tipo. */
  reglasTipoCliente: z.array(z.object({ texto: textoRegla, tipo: z.enum(TIPOS_CLIENTE) })).max(300),
  /** Marcar como municipales los clientes con RUT 69.xxx.xxx (rango de las municipalidades). */
  rut69Municipal: z.boolean(),
  /** Contratos o productos que cubren varios soportes: la venta se reparte según las fracciones. */
  repartos: z.array(z.object({ texto: textoRegla, partes })).max(50),
  /** Costos compartidos: en proporción a los ingresos del mes de cada soporte, o en fracciones fijas. */
  compartidos: z.object({ regla: z.enum(["ingresos", "fijo"]), fijo: z.array(z.object({ soporte: z.enum(SOPORTES), fraccion })).max(SOPORTES.length) }),
});
export type SupuestosMedio = z.infer<typeof supuestosMedioSchema>;

export const SUPUESTOS_MEDIO_POR_DEFECTO: SupuestosMedio = {
  reglasSoporte: [
    { texto: "web", soporte: "portal" },
    { texto: "portal", soporte: "portal" },
    { texto: "digital", soporte: "portal" },
    { texto: "banner", soporte: "portal" },
    { texto: "radio", soporte: "radio" },
    { texto: "frase", soporte: "radio" },
    { texto: "cuña", soporte: "radio" },
    { texto: "tv", soporte: "tv_cable" },
    { texto: "televis", soporte: "tv_cable" },
    { texto: "cable", soporte: "tv_cable" },
  ],
  reglasTipoCliente: [
    { texto: "municipalidad", tipo: "municipal" },
    { texto: "municipio", tipo: "municipal" },
  ],
  rut69Municipal: true,
  repartos: [],
  compartidos: { regla: "ingresos", fijo: [] },
};

export const supuestosSchema = z.object({
  margen: z.object({
    /** Costo financiero del plazo de pago: tasa mensual (0,015 = 1,5% al mes). */
    tasaFinancieraMensual: fraccion,
    /** Costo mensual de cada ruta (camión, chofer, combustible), prorrateado por entregas. */
    fletes: z.array(z.object({ ruta: z.string().min(1).max(80), costoMensual: monto })).max(200),
    /** Costo por entrega para rutas sin costo mensual definido. */
    fletePorEntrega: monto,
  }),
  caja: z.object({
    remuneracionesMensuales: monto,
    diaRemuneraciones: z.number().int().min(1).max(31),
    /** Tasa de PPM sobre las ventas netas del mes anterior. */
    tasaPpm: fraccion,
    diaImpuestos: z.number().int().min(1).max(31),
    /** Plazo promedio de pago a proveedores, para las compras futuras. */
    plazoProveedores: z.number().int().min(0).max(365),
    /** Egresos fijos o puntuales: arriendo, cuotas de crédito, etc. */
    egresos: z
      .array(
        z.object({
          concepto: z.string().min(1).max(120),
          monto,
          frecuencia: z.enum(["mensual", "unica"]),
          /** Día del mes (mensual) o fecha "AAAA-MM-DD" (única). */
          dia: z.number().int().min(1).max(31).nullable(),
          fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
        }),
      )
      .max(100),
    /** Saldo bajo el cual una semana se marca en riesgo. */
    saldoMinimo: monto,
    /** Semanas de historia para proyectar ventas y compras. */
    semanasHistoria: z.number().int().min(4).max(52),
  }),
  estresado: z.object({
    /** Caída de las ventas futuras (0,15 = 15%). */
    caidaVentas: fraccion,
    /** Días adicionales de atraso en todos los cobros. */
    atrasoDias: z.number().int().min(0).max(180),
    /** Documentos con más de estos días de atraso no se cobran en el escenario estresado. */
    incobrableDias: z.number().int().min(30).max(365),
  }),
  alertas: z.object({
    /** Avisar cuando un documento de un cliente pase estos días de atraso. */
    diasAtraso: z.number().int().min(15).max(365),
  }),
  /** Solo en el perfil medio. Los tableros de distribuidora no lo tienen. */
  medio: supuestosMedioSchema.optional(),
});
export type Supuestos = z.infer<typeof supuestosSchema>;

export const SUPUESTOS_POR_DEFECTO: Supuestos = {
  margen: { tasaFinancieraMensual: 0.015, fletes: [], fletePorEntrega: 8000 },
  caja: {
    remuneracionesMensuales: 0,
    diaRemuneraciones: 30,
    tasaPpm: 0.01,
    diaImpuestos: 20,
    plazoProveedores: 30,
    egresos: [],
    saldoMinimo: 0,
    semanasHistoria: 12,
  },
  estresado: { caidaVentas: 0.15, atrasoDias: 7, incobrableDias: 90 },
  alertas: { diasAtraso: 60 },
};

/** Completa con los valores por defecto lo que falte o no sea válido. */
export function normalizarSupuestos(valor: unknown): Supuestos {
  const v = (valor ?? {}) as Partial<Record<keyof Supuestos, object>>;
  const mezcla = {
    margen: { ...SUPUESTOS_POR_DEFECTO.margen, ...(v.margen ?? {}) },
    caja: { ...SUPUESTOS_POR_DEFECTO.caja, ...(v.caja ?? {}) },
    estresado: { ...SUPUESTOS_POR_DEFECTO.estresado, ...(v.estresado ?? {}) },
    alertas: { ...SUPUESTOS_POR_DEFECTO.alertas, ...(v.alertas ?? {}) },
    // El bloque del medio solo se completa si existe: los supuestos de una distribuidora quedan iguales.
    ...(v.medio ? { medio: { ...SUPUESTOS_MEDIO_POR_DEFECTO, ...v.medio } } : {}),
  };
  const r = supuestosSchema.safeParse(mezcla);
  return r.success ? r.data : SUPUESTOS_POR_DEFECTO;
}

/** Supuestos del medio, o los de por defecto si el tablero aún no los tiene. */
export const medioDe = (s: Supuestos): SupuestosMedio => s.medio ?? SUPUESTOS_MEDIO_POR_DEFECTO;

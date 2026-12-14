import { z } from "zod";

// ---------------------------------------------------------------------------
// Ítems y totales
// ---------------------------------------------------------------------------

export const MODALIDADES = ["unico", "mensual", "exito"] as const;
export type Modalidad = (typeof MODALIDADES)[number];
export const NOMBRE_MODALIDAD: Record<Modalidad, string> = {
  unico: "Pago único",
  mensual: "Mensual",
  exito: "Fee de éxito",
};

export interface ItemPropuesta {
  descripcion: string;
  modalidad: Modalidad;
  /** unico: total; mensual: por mes. UF netas. */
  montoUf: number | null;
  meses: number | null;
  /** exito: % sobre el capital levantado. */
  pctExito: number | null;
}

export interface TotalesPropuesta {
  unicoUf: number;
  mensualUf: number;
  /** Meses del retainer más largo. */
  meses: number;
  /** Pagos únicos + mensualidades por sus meses: lo comprometido, sin el fee de éxito. */
  contratoUf: number;
  exitoPct: number[];
}

export function totalesPropuesta(items: ItemPropuesta[]): TotalesPropuesta {
  let unicoUf = 0;
  let mensualUf = 0;
  let contratoUf = 0;
  let meses = 0;
  const exitoPct: number[] = [];
  for (const it of items) {
    if (it.modalidad === "unico") {
      unicoUf += it.montoUf ?? 0;
      contratoUf += it.montoUf ?? 0;
    } else if (it.modalidad === "mensual") {
      mensualUf += it.montoUf ?? 0;
      contratoUf += (it.montoUf ?? 0) * (it.meses ?? 0);
      meses = Math.max(meses, it.meses ?? 0);
    } else if (it.pctExito !== null) {
      exitoPct.push(it.pctExito);
    }
  }
  return { unicoUf, mensualUf, meses, contratoUf, exitoPct };
}

/** Texto de precio de un ítem, igual en pantalla, enlace público y PDF. */
export function precioItem(it: ItemPropuesta): string {
  const uf = (n: number) => `${n.toLocaleString("es-CL", { maximumFractionDigits: 2 })} UF`;
  if (it.modalidad === "unico") return uf(it.montoUf ?? 0);
  if (it.modalidad === "mensual") return `${uf(it.montoUf ?? 0)} al mes × ${it.meses} ${it.meses === 1 ? "mes" : "meses"}`;
  return `${(it.pctExito ?? 0).toLocaleString("es-CL")}% del capital levantado`;
}

export const itemSchema = z
  .object({
    descripcion: z.string().trim().min(1).max(500),
    modalidad: z.enum(MODALIDADES),
    montoUf: z.number().min(0).max(1e8).nullable(),
    meses: z.number().int().min(1).max(60).nullable(),
    pctExito: z.number().min(0).max(100).nullable(),
  })
  .refine(
    (i) =>
      (i.modalidad === "unico" && i.montoUf !== null) ||
      (i.modalidad === "mensual" && i.montoUf !== null && i.meses !== null) ||
      (i.modalidad === "exito" && i.pctExito !== null),
    { message: "Cada ítem necesita su monto (y meses si es mensual, o % si es de éxito)." },
  );

// ---------------------------------------------------------------------------
// Estados
// ---------------------------------------------------------------------------

export const ESTADOS_PROPUESTA = ["borrador", "enviada", "aceptada", "rechazada"] as const;
export type EstadoPropuesta = (typeof ESTADOS_PROPUESTA)[number];
export const NOMBRE_ESTADO_PROPUESTA: Record<EstadoPropuesta | "vencida", string> = {
  borrador: "Borrador",
  enviada: "Enviada",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  vencida: "Vencida",
};

/** Una propuesta enviada cuya validez ya pasó se muestra como vencida (el enlace deja de aceptar). */
export function estadoVisible(p: { estado: EstadoPropuesta; validaHasta: string | null }, hoy: string): EstadoPropuesta | "vencida" {
  if (p.estado === "enviada" && p.validaHasta && p.validaHasta < hoy) return "vencida";
  return p.estado;
}

// ---------------------------------------------------------------------------
// Cotizador (adaptado del cotizador de consultoría de Vantra)
// ---------------------------------------------------------------------------

export const ROLES = ["socio", "senior", "analista"] as const;
export type Rol = (typeof ROLES)[number];
export const NOMBRE_ROL: Record<Rol, string> = { socio: "Socio", senior: "Consultor senior", analista: "Analista" };

export type Nivel = "baja" | "media" | "alta";
export interface Contexto {
  competencia: Nivel;
  urgencia: Nivel;
  relacion: "nuevo" | "recurrente";
}

export const configCotizadorSchema = z.object({
  costoHoraUf: z.object({ socio: z.number().min(0).max(100), senior: z.number().min(0).max(100), analista: z.number().min(0).max(100) }),
  /** Margen que se busca sobre el precio. */
  margenObjetivoPct: z.number().min(0).max(95),
  /** Nunca cotizar bajo costo × piso. */
  pisoMultiplicador: z.number().min(1).max(10),
  /** % del valor anual para el cliente que se considera el máximo razonable. */
  techoPctValor: z.number().min(0).max(100),
  /** Días de validez de una propuesta. */
  diasValidez: z.number().int().min(1).max(180),
  feeExitoPct: z.number().min(0).max(100),
});
export type ConfigCotizador = z.infer<typeof configCotizadorSchema>;

/** Valores de partida: ajustarlos desde /erp/ajustes. */
export const CONFIG_COTIZADOR_DEFECTO: ConfigCotizador = {
  costoHoraUf: { socio: 2.5, senior: 1.5, analista: 0.8 },
  margenObjetivoPct: 50,
  pisoMultiplicador: 1.5,
  techoPctValor: 20,
  diasValidez: 30,
  feeExitoPct: 7,
};

export function normalizarConfigCotizador(raw: unknown): ConfigCotizador {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const forma = configCotizadorSchema.shape;
  const campo = <K extends Exclude<keyof ConfigCotizador, "costoHoraUf">>(k: K): ConfigCotizador[K] => {
    const v = forma[k].safeParse(r[k]);
    return (v.success ? v.data : CONFIG_COTIZADOR_DEFECTO[k]) as ConfigCotizador[K];
  };
  const costos = (r.costoHoraUf && typeof r.costoHoraUf === "object" ? r.costoHoraUf : {}) as Record<string, unknown>;
  const costo = (rol: Rol) => {
    const v = forma.costoHoraUf.shape[rol].safeParse(costos[rol]);
    return v.success ? v.data : CONFIG_COTIZADOR_DEFECTO.costoHoraUf[rol];
  };
  return {
    costoHoraUf: { socio: costo("socio"), senior: costo("senior"), analista: costo("analista") },
    margenObjetivoPct: campo("margenObjetivoPct"),
    pisoMultiplicador: campo("pisoMultiplicador"),
    techoPctValor: campo("techoPctValor"),
    diasValidez: campo("diasValidez"),
    feeExitoPct: campo("feeExitoPct"),
  };
}

export interface EntradaCotizador {
  horas: Record<Rol, number>;
  /** Ahorro, ingreso o riesgo evitado para el cliente en un año. 0 = sin ancla de valor. */
  valorAnualUf: number;
  contexto: Contexto;
}

export interface ResultadoCotizador {
  horas: number;
  costoUf: number;
  pisoUf: number;
  objetivoUf: number;
  techoUf: number | null;
  /** 0 = piso, 1 = techo. */
  posicion: number;
  sugeridoUf: number;
  fuente: "valor" | "costo" | "piso";
  margenPct: number | null;
  semaforo: "verde" | "amarillo" | "rojo";
  alertas: string[];
}

const AJUSTE_COMPETENCIA: Record<Nivel, number> = { baja: 0.2, media: 0, alta: -0.2 };
const AJUSTE_URGENCIA: Record<Nivel, number> = { baja: -0.1, media: 0, alta: 0.15 };
const AJUSTE_RELACION = { nuevo: -0.1, recurrente: 0.1 } as const;

export function posicion(c: Contexto) {
  return Math.min(1, Math.max(0, 0.5 + AJUSTE_COMPETENCIA[c.competencia] + AJUSTE_URGENCIA[c.urgencia] + AJUSTE_RELACION[c.relacion]));
}

/**
 * Precio sugerido para un trabajo: el costo (horas por rol) fija el piso y el precio objetivo; el valor
 * para el cliente fija un techo. Entre piso y techo, el contexto (competencia, urgencia, relación) dice
 * dónde pararse. Sin valor declarado, se sugiere el precio objetivo por costo.
 */
export function cotizar(e: EntradaCotizador, cfg: ConfigCotizador): ResultadoCotizador {
  const alertas: string[] = [];
  const horas = ROLES.reduce((s, r) => s + Math.max(0, e.horas[r] || 0), 0);
  const costoUf = ROLES.reduce((s, r) => s + Math.max(0, e.horas[r] || 0) * cfg.costoHoraUf[r], 0);
  const pisoUf = costoUf * cfg.pisoMultiplicador;
  const objetivoUf = Math.max(pisoUf, costoUf / (1 - cfg.margenObjetivoPct / 100));
  const techoUf = e.valorAnualUf > 0 ? (e.valorAnualUf * cfg.techoPctValor) / 100 : null;
  const pos = posicion(e.contexto);
  if (horas <= 0) alertas.push("Faltan las horas estimadas.");

  let sugeridoUf: number;
  let fuente: ResultadoCotizador["fuente"];
  if (techoUf === null) {
    sugeridoUf = objetivoUf;
    fuente = "costo";
    alertas.push("Sin valor para el cliente: el precio sale solo del costo.");
  } else if (techoUf <= pisoUf) {
    sugeridoUf = pisoUf;
    fuente = "piso";
    alertas.push("El valor para el cliente no alcanza a cubrir el piso: conviene achicar el alcance.");
  } else {
    sugeridoUf = pisoUf + pos * (techoUf - pisoUf);
    fuente = "valor";
  }
  const margenPct = sugeridoUf > 0 ? ((sugeridoUf - costoUf) / sugeridoUf) * 100 : null;
  const semaforo: ResultadoCotizador["semaforo"] =
    costoUf <= 0 || margenPct === null ? "rojo" : margenPct >= cfg.margenObjetivoPct - 1e-9 ? "verde" : "amarillo";
  return { horas, costoUf, pisoUf, objetivoUf, techoUf, posicion: pos, sugeridoUf, fuente, margenPct, semaforo, alertas };
}

// ---------------------------------------------------------------------------
// Plantillas por servicio
// ---------------------------------------------------------------------------

export interface PlantillaPropuesta {
  titulo: string;
  alcance: string;
  items: ItemPropuesta[];
}

const CONDICIONES =
  "Valores en UF, netos de IVA. Los pagos únicos se facturan al aceptar la propuesta, salvo que se indiquen hitos. " +
  "Las mensualidades se facturan por mes anticipado. La información del cliente se trata como confidencial.";
export const CONDICIONES_DEFECTO = CONDICIONES;

export function plantillaServicio(servicio: string | null, cfg: ConfigCotizador): PlantillaPropuesta {
  switch (servicio) {
    case "margen_caja":
      return {
        titulo: "Programa de Margen y Caja",
        alcance:
          "Puesta en marcha del Tablero de Margen y Caja con los datos de la empresa (ventas, cartera, pagos, banco y SII), " +
          "línea base y metas del programa, y acompañamiento mensual: lectura de margen por cliente y producto, " +
          "orden de cobranza y caja a 13 semanas.",
        items: [
          { descripcion: "Puesta en marcha: carga de datos, línea base y metas", modalidad: "unico", montoUf: 0, meses: null, pctExito: null },
          { descripcion: "Acompañamiento mensual y tablero", modalidad: "mensual", montoUf: 0, meses: 6, pctExito: null },
        ],
      };
    case "valorizacion":
      return {
        titulo: "Valorización Defendible y Hoja de Ruta",
        alcance:
          "Valorización de la empresa con supuestos defendibles frente a inversionistas o compradores, y hoja de ruta " +
          "de las brechas que más mueven el valor (caja, riesgo, evidencia, dato, flujo y control).",
        items: [
          { descripcion: "Hito 1: diagnóstico profundo y modelo financiero", modalidad: "unico", montoUf: 0, meses: null, pctExito: null },
          { descripcion: "Hito 2: valorización, informe y hoja de ruta", modalidad: "unico", montoUf: 0, meses: null, pctExito: null },
        ],
      };
    case "sala":
      return {
        titulo: "Preparación y acompañamiento de ronda de capital",
        alcance:
          "Ordenamiento de la evidencia en la Sala de inversionistas (checklist, documentos y modelo), preparación del " +
          "material para inversionistas y acompañamiento de la ronda hasta el cierre.",
        items: [
          { descripcion: "Preparación de la sala y del material para inversionistas", modalidad: "unico", montoUf: 0, meses: null, pctExito: null },
          {
            descripcion: "Fee de éxito sobre el capital efectivamente levantado con inversionistas de la sala",
            modalidad: "exito",
            montoUf: null,
            meses: null,
            pctExito: cfg.feeExitoPct,
          },
        ],
      };
    case "ley_21719":
      return {
        titulo: "Adecuación a la Ley 21.719 de protección de datos",
        alcance: "Diagnóstico de cumplimiento, plan de adecuación y acompañamiento con DPOnet 360.",
        items: [
          { descripcion: "Diagnóstico y plan de adecuación", modalidad: "unico", montoUf: 0, meses: null, pctExito: null },
          { descripcion: "Acompañamiento mensual DPOnet 360", modalidad: "mensual", montoUf: 0, meses: 12, pctExito: null },
        ],
      };
    default:
      return { titulo: "Propuesta de servicios", alcance: "", items: [{ descripcion: "Servicio", modalidad: "unico", montoUf: 0, meses: null, pctExito: null }] };
  }
}

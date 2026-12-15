/**
 * Cálculos puros de la sala: semáforo de preparación y seguimiento de la ronda.
 */
import { INSTRUMENTOS, PILARES_SALA, type EstadoChecklist, type PilarSala } from "./plantilla";

export interface ItemParaSemaforo {
  pilar: PilarSala;
  estado: EstadoChecklist;
}

export type Color = "rojo" | "amarillo" | "verde";

export interface SemaforoPilar {
  pilar: PilarSala;
  total: number;
  aprobados: number;
  entregados: number;
  /** Porcentaje aprobado por la consultora, sobre los ítems que aplican (0 a 100). */
  porcentaje: number;
  color: Color;
}

export interface Semaforo {
  pilares: SemaforoPilar[];
  porcentajeTotal: number;
  /** Todos los pilares alcanzan el umbral para abrir la sala a inversionistas. */
  listaParaAbrir: boolean;
}

/**
 * Cuenta solo lo aprobado por la consultora ("entregado" aún no cuenta). Los ítems "no aplica" se
 * excluyen. Un pilar sin ítems que apliquen queda en 100%.
 * Verde: alcanza el umbral. Amarillo: al menos la mitad del umbral. Rojo: menos.
 */
export function calcularSemaforo(items: ItemParaSemaforo[], umbral = 80): Semaforo {
  const color = (p: number): Color => (p >= umbral ? "verde" : p >= umbral / 2 ? "amarillo" : "rojo");
  let aplicanTotal = 0;
  let aprobadosTotal = 0;
  const pilares = (Object.keys(PILARES_SALA) as PilarSala[]).map((pilar) => {
    const delPilar = items.filter((i) => i.pilar === pilar && i.estado !== "no_aplica");
    const aprobados = delPilar.filter((i) => i.estado === "aprobado").length;
    const entregados = delPilar.filter((i) => i.estado === "entregado").length;
    aplicanTotal += delPilar.length;
    aprobadosTotal += aprobados;
    const porcentaje = delPilar.length ? Math.floor((aprobados / delPilar.length) * 100) : 100;
    return { pilar, total: delPilar.length, aprobados, entregados, porcentaje, color: color(porcentaje) };
  });
  return {
    pilares,
    porcentajeTotal: aplicanTotal ? Math.floor((aprobadosTotal / aplicanTotal) * 100) : 100,
    listaParaAbrir: pilares.every((p) => p.porcentaje >= umbral),
  };
}

export const ETAPAS_RONDA = {
  contactado: "Contactado",
  reunion: "Reunión",
  sala_abierta: "Sala abierta",
  oferta: "Oferta",
  cierre: "Cierre",
  descartado: "Descartado",
} as const;
export type EtapaRonda = keyof typeof ETAPAS_RONDA;

export const ORIGENES = { consultora: "Arquivaloris", cliente: "Cliente", otro: "Otro" } as const;
export type Origen = keyof typeof ORIGENES;

export interface InversionistaParaRonda {
  etapa: EtapaRonda;
  origen: Origen;
  montoComprometido: number | null;
  montoCerrado: number | null;
}

export interface ResumenRonda {
  meta: number | null;
  /** Ofertas vigentes: comprometido en etapa oferta, más lo cerrado. */
  comprometido: number;
  cerrado: number;
  avanceMeta: number | null;
  feePct: number;
  feeMinimo: number | null;
  /** Fee de éxito sobre todo lo cerrado, con el mínimo si corresponde. */
  fee: number;
  /** El fee quedó en el mínimo (el porcentaje daba menos). */
  aplicaMinimo: boolean;
  cerradoPorOrigen: Record<Origen, number>;
  porEtapa: Record<EtapaRonda, number>;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/**
 * El fee de éxito se calcula sobre lo cerrado (etapa "cierre"), como dice la propuesta. El desglose por
 * origen deja constancia de qué inversionista llegó por la consultora, por si el cobro se discute.
 */
export function resumirRonda(
  invs: InversionistaParaRonda[],
  meta: number | null,
  feePct: number,
  feeMinimo: number | null = null,
): ResumenRonda {
  const porEtapa = Object.fromEntries(Object.keys(ETAPAS_RONDA).map((e) => [e, 0])) as Record<EtapaRonda, number>;
  const cerradoPorOrigen: Record<Origen, number> = { consultora: 0, cliente: 0, otro: 0 };
  let comprometido = 0;
  let cerrado = 0;
  for (const i of invs) {
    porEtapa[i.etapa] += 1;
    if (i.etapa === "cierre") {
      const monto = i.montoCerrado ?? i.montoComprometido ?? 0;
      cerrado += monto;
      cerradoPorOrigen[i.origen] += monto;
      comprometido += monto;
    } else if (i.etapa === "oferta") {
      comprometido += i.montoComprometido ?? 0;
    }
  }
  // Es un fee de éxito: sin nada cerrado no hay fee, ni siquiera el mínimo.
  const porPorcentaje = redondear((cerrado * feePct) / 100);
  const aplicaMinimo = cerrado > 0 && feeMinimo !== null && feeMinimo > porPorcentaje;
  return {
    meta,
    comprometido: redondear(comprometido),
    cerrado: redondear(cerrado),
    avanceMeta: meta ? Math.round((cerrado / meta) * 1000) / 10 : null,
    feePct,
    feeMinimo,
    fee: aplicaMinimo ? redondear(feeMinimo!) : porPorcentaje,
    aplicaMinimo,
    cerradoPorOrigen,
    porEtapa,
  };
}

export function formatoMonto(n: number | null | undefined, moneda: string): string {
  if (n === null || n === undefined) return "—";
  const decimales = moneda === "CLP" ? 0 : 2;
  const txt = new Intl.NumberFormat("es-CL", { maximumFractionDigits: decimales, minimumFractionDigits: 0 }).format(n);
  return moneda === "CLP" ? `$${txt}` : `${txt} ${moneda}`;
}

export interface TerminosParaMostrar {
  instrumento: keyof typeof INSTRUMENTOS | null;
  valorizacionPre: number | null;
  tope: number | null;
  descuentoPct: number | null;
  ticketMinimo: number | null;
}

/**
 * Términos de la ronda como pares etiqueta y valor, solo los que están definidos. En acciones se habla
 * de valorización pre-money; en nota convertible o SAFE, de tope de valorización y descuento.
 */
export function describirTerminos(t: TerminosParaMostrar, moneda: string): { etiqueta: string; valor: string }[] {
  const filas: { etiqueta: string; valor: string }[] = [];
  if (t.instrumento) filas.push({ etiqueta: "Instrumento", valor: INSTRUMENTOS[t.instrumento] });
  if (t.valorizacionPre !== null) filas.push({ etiqueta: "Valorización pre-money", valor: formatoMonto(t.valorizacionPre, moneda) });
  if (t.tope !== null) filas.push({ etiqueta: "Tope de valorización", valor: formatoMonto(t.tope, moneda) });
  if (t.descuentoPct !== null) filas.push({ etiqueta: "Descuento", valor: `${t.descuentoPct}%` });
  if (t.ticketMinimo !== null) filas.push({ etiqueta: "Ticket mínimo", valor: formatoMonto(t.ticketMinimo, moneda) });
  return filas;
}

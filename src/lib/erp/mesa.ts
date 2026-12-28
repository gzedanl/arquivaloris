/**
 * Mesa de trabajo de un encargo: hoja de ruta por etapas con condiciones de avance y requerimientos de información.
 * Aquí solo hay tipos, la plantilla genérica y cálculos puros; los datos viven en la base (mesa_* en Supabase).
 * Este repositorio es público: ningún dato de un cliente va en este archivo.
 */
import type { Persona } from "./tipos";

export const ESTADOS_REQUERIMIENTO = ["pendiente_solicitar", "solicitado", "recibido", "en_revision", "observado", "validado"] as const;
export type EstadoRequerimiento = (typeof ESTADOS_REQUERIMIENTO)[number];
export const NOMBRE_ESTADO_REQ: Record<EstadoRequerimiento, string> = {
  pendiente_solicitar: "Pendiente de solicitar",
  solicitado: "Solicitado",
  recibido: "Recibido",
  en_revision: "En revisión",
  observado: "Observado o incompleto",
  validado: "Validado",
};
/** Estados en que la información todavía no llega o hay que pedirla de nuevo. */
export const ESPERA_AL_CLIENTE: readonly EstadoRequerimiento[] = ["pendiente_solicitar", "solicitado", "observado"];

export const PRIORIDADES = ["alta", "media", "baja"] as const;
export type Prioridad = (typeof PRIORIDADES)[number];
export const NOMBRE_PRIORIDAD: Record<Prioridad, string> = { alta: "Alta", media: "Media", baja: "Baja" };

/** Categorías iniciales de requerimientos, con el prefijo de su código. */
export const CATEGORIAS_REQUERIMIENTO = [
  { id: "societario_legal", nombre: "Antecedentes societarios y legales", prefijo: "LEG" },
  { id: "contable_financiera", nombre: "Información contable y financiera", prefijo: "FIN" },
  { id: "tributaria", nombre: "Información tributaria", prefijo: "TRI" },
  { id: "endeudamiento", nombre: "Endeudamiento y compromisos financieros", prefijo: "DEU" },
  { id: "comercial", nombre: "Información comercial", prefijo: "COM" },
  { id: "clientes_contratos", nombre: "Clientes y contratos publicitarios", prefijo: "CLI" },
  { id: "costos_operacion", nombre: "Costos y estructura operacional", prefijo: "COS" },
  { id: "audiencias", nombre: "Audiencias y métricas digitales", prefijo: "AUD" },
  { id: "activos_pi", nombre: "Activos tecnológicos, marcas y propiedad intelectual", prefijo: "PI" },
  { id: "personas", nombre: "Recursos humanos", prefijo: "RRHH" },
  { id: "estrategia_inversion", nombre: "Estrategia y necesidades de inversión", prefijo: "INV" },
] as const;
export type Categoria = (typeof CATEGORIAS_REQUERIMIENTO)[number]["id"];
export const categoria = (id: string) => CATEGORIAS_REQUERIMIENTO.find((c) => c.id === id) ?? null;

/** Plantilla genérica de un mandato de levantamiento de capital: etapas y sus condiciones de avance. */
export const PLANTILLA_LEVANTAMIENTO: { numero: number; nombre: string; objetivo: string; condiciones: string[] }[] = [
  {
    numero: 0,
    nombre: "Formalización",
    objetivo: "Propuesta confirmada, confidencialidad firmada, partes, honorarios y canje formalizados, interlocutores definidos.",
    condiciones: [
      "Propuesta confirmada por escrito",
      "Acuerdo de confidencialidad firmado",
      "Partes contratantes identificadas",
      "Honorarios y condiciones del canje formalizados",
      "Interlocutores definidos por ambas partes",
    ],
  },
  {
    numero: 1,
    nombre: "Diagnóstico",
    objetivo: "Información recopilada y validada, negocio comprendido, diagnóstico económico y financiero, dependencias estructurales.",
    condiciones: ["Requerimientos críticos validados", "Diagnóstico económico y financiero aprobado", "Dependencias estructurales identificadas"],
  },
  {
    numero: 2,
    nombre: "Modelación y valorización",
    objetivo: "Modelo de negocios y financiero, proyecciones y escenarios, necesidades de capital, valorización preliminar.",
    condiciones: ["Modelo financiero aprobado", "Necesidad de capital definida", "Valorización preliminar aprobada"],
  },
  {
    numero: 3,
    nombre: "Arquitectura de inversión",
    objetivo: "Tesis de inversión, alternativas de financiamiento, estructura preliminar y perfil de inversionista.",
    condiciones: ["Tesis de inversión aprobada", "Estructura preliminar acordada con el cliente", "Perfil de inversionista definido"],
  },
  {
    numero: 4,
    nombre: "Preparación para inversionistas",
    objetivo: "Pitch deck, resumen ejecutivo, modelo para inversionistas, Data Room y preparación de respuestas.",
    condiciones: ["Pitch deck aprobado", "Resumen ejecutivo aprobado", "Data Room para inversionistas listo"],
  },
  {
    numero: 5,
    nombre: "Levantamiento de capital",
    objetivo: "Inversionistas identificados y autorizados por el cliente, presentaciones, seguimiento y negociación.",
    condiciones: ["Lista de inversionistas autorizada por el cliente", "Oferta o carta de intención recibida"],
  },
  {
    numero: 6,
    nombre: "Cierre",
    objetivo: "Due diligence coordinado, negociación económica, formalización con asesores, desembolso y liquidación de honorarios.",
    condiciones: ["Operación formalizada", "Desembolso confirmado", "Honorarios liquidados"],
  },
];

export type EstadoEtapa = "pendiente" | "en_curso" | "cerrada";
export const NOMBRE_ESTADO_ETAPA: Record<EstadoEtapa, string> = { pendiente: "Pendiente", en_curso: "En curso", cerrada: "Cerrada" };

export interface Condicion {
  id: string;
  etapaId: string;
  texto: string;
  orden: number;
  cumplidaAt: string | null;
  cumplidaPor: Persona | null;
}

export interface Etapa {
  id: string;
  numero: number;
  nombre: string;
  objetivo: string | null;
  estado: EstadoEtapa;
  inicio: string | null;
  fin: string | null;
  cerradaAt: string | null;
  cerradaPor: Persona | null;
  condiciones: Condicion[];
}

export interface Requerimiento {
  id: string;
  codigo: string;
  categoria: string;
  descripcion: string;
  finalidad: string | null;
  prioridad: Prioridad;
  proveedor: string | null;
  analista: Persona | null;
  /** AAAA-MM-DD */
  solicitadoEl: string | null;
  comprometidoEl: string | null;
  estado: EstadoRequerimiento;
  enlace: string | null;
  observaciones: string | null;
  etapaId: string | null;
  archivado: boolean;
}

export interface DatosRequerimiento {
  categoria: Categoria;
  descripcion: string;
  finalidad: string | null;
  prioridad: Prioridad;
  proveedor: string | null;
  analistaId: string | null;
  solicitadoEl: string | null;
  comprometidoEl: string | null;
  estado: EstadoRequerimiento;
  enlace: string | null;
  observaciones: string | null;
  etapaId: string | null;
}

export interface Cambio {
  id: number;
  tabla: string;
  filaId: string;
  campo: string;
  antes: string | null;
  despues: string | null;
  persona: Persona | null;
  at: string;
}

/** Siguiente código libre de la categoría: FIN-001, FIN-002… (los archivados también cuentan, para no repetir). */
export function siguienteCodigo(categoriaId: string, existentes: string[]): string {
  const c = categoria(categoriaId);
  if (!c) throw new Error("Categoría desconocida");
  const prefijo = `${c.prefijo}-`;
  const max = existentes.filter((x) => x.startsWith(prefijo)).reduce((m, x) => Math.max(m, Number(x.slice(prefijo.length)) || 0), 0);
  return `${prefijo}${String(max + 1).padStart(3, "0")}`;
}

/** Dominios donde pueden vivir los documentos. La Mesa guarda el enlace, no el archivo. */
export const DOMINIOS_DOCUMENTOS = ["drive.google.com", "docs.google.com", "sharepoint.com", "onedrive.live.com", "1drv.ms", "dropbox.com"];

/** Devuelve el enlace limpio si es https y de un dominio aceptado; si no, un mensaje. */
export function revisarEnlace(texto: string): { ok: true; enlace: string } | { ok: false; mensaje: string } {
  let u: URL;
  try {
    u = new URL(texto.trim());
  } catch {
    return { ok: false, mensaje: "El enlace no es una dirección válida." };
  }
  if (u.protocol !== "https:" || u.username || u.password) return { ok: false, mensaje: "El enlace debe empezar con https://" };
  const host = u.hostname.toLowerCase();
  if (!DOMINIOS_DOCUMENTOS.some((d) => host === d || host.endsWith(`.${d}`))) {
    return { ok: false, mensaje: "El documento debe estar en Google Drive, OneDrive, SharePoint o Dropbox." };
  }
  return { ok: true, enlace: u.toString() };
}

export interface ResumenMesa {
  etapaActual: Etapa | null;
  etapasCerradas: number;
  etapasTotal: number;
  condicionesCumplidas: number;
  condicionesTotal: number;
  requerimientos: number;
  validados: number;
  porEstado: Record<EstadoRequerimiento, number>;
  /** Comprometidos para antes de hoy y que todavía no llegan (o hay que pedir de nuevo). */
  vencidos: Requerimiento[];
  /** Llegaron y esperan revisión del equipo. */
  porRevisar: Requerimiento[];
  porAnalista: { persona: Persona | null; abiertos: number; validados: number }[];
  /** Avance por resultados: requerimientos validados y condiciones cumplidas, no tareas hechas. 0 a 100. */
  avance: number;
}

export function resumirMesa(etapas: Etapa[], requerimientos: Requerimiento[], hoy: string): ResumenMesa {
  const activos = requerimientos.filter((r) => !r.archivado);
  const porEstado = Object.fromEntries(ESTADOS_REQUERIMIENTO.map((e) => [e, 0])) as Record<EstadoRequerimiento, number>;
  for (const r of activos) porEstado[r.estado]++;
  const condiciones = etapas.flatMap((e) => e.condiciones);
  const cumplidas = condiciones.filter((c) => c.cumplidaAt).length;
  const validados = porEstado.validado;
  const analistas = new Map<string, { persona: Persona | null; abiertos: number; validados: number }>();
  for (const r of activos) {
    const k = r.analista?.id ?? "";
    const a = analistas.get(k) ?? { persona: r.analista, abiertos: 0, validados: 0 };
    if (r.estado === "validado") a.validados++;
    else a.abiertos++;
    analistas.set(k, a);
  }
  const ordenadas = [...etapas].sort((a, b) => a.numero - b.numero);
  // Cada etapa pesa lo mismo: cerrada cuenta entera; abierta, según sus condiciones cumplidas, hasta 90 % mientras
  // un administrador no la cierra (cumplir condiciones no es lo mismo que aprobar el paso).
  const avanceRuta = ordenadas.length
    ? ordenadas.reduce((s, e) => {
        if (e.estado === "cerrada") return s + 1;
        const total = e.condiciones.length;
        return s + (total ? e.condiciones.filter((c) => c.cumplidaAt).length / total : 0) * 0.9;
      }, 0) / ordenadas.length
    : 0;
  return {
    etapaActual: ordenadas.find((e) => e.estado !== "cerrada") ?? null,
    etapasCerradas: ordenadas.filter((e) => e.estado === "cerrada").length,
    etapasTotal: ordenadas.length,
    condicionesCumplidas: cumplidas,
    condicionesTotal: condiciones.length,
    requerimientos: activos.length,
    validados,
    porEstado,
    vencidos: activos
      .filter((r) => r.comprometidoEl && r.comprometidoEl < hoy && ESPERA_AL_CLIENTE.includes(r.estado))
      .sort((a, b) => a.comprometidoEl!.localeCompare(b.comprometidoEl!)),
    porRevisar: activos.filter((r) => r.estado === "recibido" || r.estado === "en_revision"),
    porAnalista: [...analistas.values()].sort((a, b) => b.abiertos - a.abiertos),
    avance: Math.round(avanceRuta * 100),
  };
}

export interface FilaPlanilla {
  categoria: Categoria;
  descripcion: string;
  finalidad: string | null;
  prioridad: Prioridad;
  proveedor: string | null;
  comprometidoEl: string | null;
}

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Fecha en AAAA-MM-DD o DD-MM-AAAA (también con /). */
function leerFecha(s: string): string | null | undefined {
  const t = s.trim();
  if (!t) return null;
  let m = t.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = t.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return undefined;
}

/**
 * Lee filas copiadas de una planilla (separadas por tabulación), con columnas:
 * Categoría · Descripción · Finalidad · Prioridad · Quién entrega · Fecha comprometida. La primera fila puede ser el encabezado.
 * La categoría puede ir por nombre, por prefijo (FIN) o por clave.
 */
export function leerPlanilla(texto: string): { filas: FilaPlanilla[]; errores: string[] } {
  const filas: FilaPlanilla[] = [];
  const errores: string[] = [];
  const lineas = texto.replace(/\r/g, "").split("\n");
  lineas.forEach((linea, i) => {
    if (!linea.trim()) return;
    const [cat = "", descripcion = "", finalidad = "", prioridad = "", proveedor = "", fecha = ""] = linea.split("\t");
    const n = i + 1;
    if (i === 0 && sinTildes(cat).startsWith("categor")) return;
    const c = CATEGORIAS_REQUERIMIENTO.find((x) => sinTildes(x.nombre) === sinTildes(cat) || x.prefijo === cat.trim().toUpperCase() || x.id === sinTildes(cat));
    if (!c) return void errores.push(`Fila ${n}: no reconozco la categoría "${cat.trim()}".`);
    if (!descripcion.trim()) return void errores.push(`Fila ${n}: falta la descripción.`);
    const p = sinTildes(prioridad) || "media";
    if (!(PRIORIDADES as readonly string[]).includes(p)) return void errores.push(`Fila ${n}: la prioridad debe ser alta, media o baja.`);
    const f = leerFecha(fecha);
    if (f === undefined) return void errores.push(`Fila ${n}: no entiendo la fecha "${fecha.trim()}".`);
    filas.push({
      categoria: c.id,
      descripcion: descripcion.trim().slice(0, 1000),
      finalidad: finalidad.trim().slice(0, 1000) || null,
      prioridad: p as Prioridad,
      proveedor: proveedor.trim().slice(0, 200) || null,
      comprometidoEl: f,
    });
  });
  if (filas.length > 300) errores.push("Pega hasta 300 filas por vez.");
  return { filas, errores };
}

/** Nombre legible del campo para el historial. */
export const NOMBRE_CAMPO: Record<string, string> = {
  creado: "creó",
  borrado: "borró",
  estado: "estado",
  enlace: "enlace",
  analista_id: "analista",
  comprometido_el: "fecha comprometida",
  solicitado_el: "fecha de solicitud",
  descripcion: "descripción",
  finalidad: "finalidad",
  prioridad: "prioridad",
  proveedor: "quién entrega",
  observaciones: "observaciones",
  categoria: "categoría",
  archivado: "archivado",
  cumplida_at: "condición",
  cerrada_at: "cierre",
  texto: "texto",
  nombre: "nombre",
  objetivo: "objetivo",
  inicio: "inicio",
  fin: "fin",
  etapa_id: "etapa",
};

/** Texto de un valor del historial: estados con su nombre y fechas legibles. */
export function valorCambio(campo: string, v: string | null): string {
  if (v === null || v === "") return "vacío";
  if (campo === "estado") return NOMBRE_ESTADO_REQ[v as EstadoRequerimiento] ?? NOMBRE_ESTADO_ETAPA[v as EstadoEtapa] ?? v;
  if (campo === "prioridad") return NOMBRE_PRIORIDAD[v as Prioridad] ?? v;
  if (campo === "categoria") return categoria(v)?.nombre ?? v;
  if (campo === "archivado") return v === "true" ? "sí" : "no";
  if (campo === "cumplida_at") return "cumplida";
  return v.length > 80 ? `${v.slice(0, 80)}…` : v;
}

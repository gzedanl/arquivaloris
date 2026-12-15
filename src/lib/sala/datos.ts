import "server-only";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { terminosDeFila, type TerminosRonda } from "./acceso";
import type { EtapaRonda, Origen } from "./calculos";
import type { ResumenModelo } from "./modelo";
import type { EstadoChecklist, PilarSala, TemaSala, TipoFijo } from "./plantilla";

/**
 * Lecturas de la sala. Todas usan la sesión del usuario: lo que devuelven ya viene filtrado por las
 * políticas de acceso (un inversionista recibe solo lo publicado para él).
 */

function fallar(contexto: string, error: { message: string } | null): never {
  throw new Error(`${contexto}: ${error?.message ?? "error desconocido"}`);
}

export interface FilaSala {
  id: string;
  nombre: string;
  empresa: string;
  estado: string;
  createdAt: string;
}

export async function listarSalas(): Promise<FilaSala[]> {
  const sb = await clienteUsuario();
  const { data, error } = await sb
    .from("salas")
    .select("id, nombre, estado, created_at, empresas(nombre)")
    .order("created_at", { ascending: false });
  if (error) fallar("listar salas", error);
  return data.map((s) => ({
    id: s.id,
    nombre: s.nombre,
    estado: s.estado,
    createdAt: s.created_at,
    empresa: (s.empresas as unknown as { nombre: string } | null)?.nombre ?? "",
  }));
}

export async function misInvitaciones() {
  const sb = await clienteUsuario();
  const { data } = await sb.rpc("sala_mis_invitaciones");
  return ((data ?? []) as { sala_id: string; sala_nombre: string; empresa_nombre: string; nda_aceptado: boolean }[]).map((r) => ({
    salaId: r.sala_id,
    sala: r.sala_nombre,
    empresa: r.empresa_nombre,
    ndaAceptado: r.nda_aceptado,
  }));
}

export async function listarEmpresas(): Promise<{ id: string; nombre: string }[]> {
  const sb = await clienteUsuario();
  const { data } = await sb.from("empresas").select("id, nombre").order("nombre").limit(1000);
  return data ?? [];
}

export interface ItemChecklist {
  id: string;
  pilar: PilarSala;
  tema: TemaSala;
  titulo: string;
  detalle: string | null;
  responsable: string | null;
  estado: EstadoChecklist;
  fechaCompromiso: string | null;
  documentoId: string | null;
  comentarioRevision: string | null;
  orden: number;
  updatedAt: string;
}

export async function listarChecklist(salaId: string): Promise<ItemChecklist[]> {
  const sb = await clienteUsuario();
  const { data, error } = await sb
    .from("sala_checklist")
    .select("id, pilar, tema, titulo, detalle, responsable, estado, fecha_compromiso, documento_id, comentario_revision, orden, updated_at")
    .eq("sala_id", salaId)
    .order("orden");
  if (error) fallar("leer checklist", error);
  return data.map((i) => ({
    id: i.id,
    pilar: i.pilar,
    tema: i.tema,
    titulo: i.titulo,
    detalle: i.detalle,
    responsable: i.responsable,
    estado: i.estado,
    fechaCompromiso: i.fecha_compromiso,
    documentoId: i.documento_id,
    comentarioRevision: i.comentario_revision,
    orden: i.orden,
    updatedAt: i.updated_at,
  }));
}

export interface Carpeta {
  id: string;
  nombre: string;
  orden: number;
  deConsultora: boolean;
}

export interface Version {
  id: string;
  numero: number;
  nombreArchivo: string;
  tipoMime: string;
  bytes: number;
  nota: string | null;
  resumen: ResumenModelo | null;
  createdAt: string;
}

export interface Documento {
  id: string;
  carpetaId: string;
  nombre: string;
  descripcion: string | null;
  tipoFijo: TipoFijo | null;
  visibleInversionistas: boolean;
  archivado: boolean;
  versionActual: number;
  versiones: Version[];
}

export async function listarCarpetasYDocumentos(salaId: string): Promise<{ carpetas: Carpeta[]; documentos: Documento[] }> {
  const sb = await clienteUsuario();
  const [{ data: c, error: e1 }, { data: d, error: e2 }] = await Promise.all([
    sb.from("sala_carpetas").select("id, nombre, orden, de_consultora").eq("sala_id", salaId).order("orden"),
    sb
      .from("sala_documentos")
      .select(
        "id, carpeta_id, nombre, descripcion, tipo_fijo, visible_inversionistas, archivado, version_actual, sala_versiones(id, numero, nombre_archivo, tipo_mime, bytes, nota, resumen, created_at)",
      )
      .eq("sala_id", salaId)
      .order("nombre"),
  ]);
  if (e1) fallar("leer carpetas", e1);
  if (e2) fallar("leer documentos", e2);
  return {
    carpetas: c.map((x) => ({ id: x.id, nombre: x.nombre, orden: x.orden, deConsultora: x.de_consultora })),
    documentos: d.map((x) => ({
      id: x.id,
      carpetaId: x.carpeta_id,
      nombre: x.nombre,
      descripcion: x.descripcion,
      tipoFijo: x.tipo_fijo,
      visibleInversionistas: x.visible_inversionistas,
      archivado: x.archivado,
      versionActual: x.version_actual,
      versiones: (x.sala_versiones as unknown as Record<string, unknown>[])
        .map((v) => ({
          id: String(v.id),
          numero: Number(v.numero),
          nombreArchivo: String(v.nombre_archivo),
          tipoMime: String(v.tipo_mime),
          bytes: Number(v.bytes),
          nota: (v.nota as string | null) ?? null,
          resumen: (v.resumen as ResumenModelo | null) ?? null,
          createdAt: String(v.created_at),
        }))
        .sort((a, b) => b.numero - a.numero),
    })),
  };
}

export interface Inversionista {
  id: string;
  nombre: string;
  correo: string;
  organizacion: string | null;
  vinculado: boolean;
  etapa: EtapaRonda;
  origen: Origen;
  montoComprometido: number | null;
  montoCerrado: number | null;
  accesoActivo: boolean;
  puedeDescargar: boolean;
  carpetasPermitidas: string[] | null;
  notas: string | null;
  invitadoAt: string | null;
  ndaVersion: string | null;
  ndaAceptadoAt: string | null;
  createdAt: string;
}

export async function listarInversionistas(salaId: string): Promise<Inversionista[]> {
  const sb = await clienteUsuario();
  const { data, error } = await sb
    .from("sala_inversionistas")
    .select(
      "id, nombre, correo, organizacion, user_id, etapa, origen, monto_comprometido, monto_cerrado, acceso_activo, puede_descargar, carpetas_permitidas, notas, invitado_at, nda_version, nda_aceptado_at, created_at",
    )
    .eq("sala_id", salaId)
    .order("created_at");
  if (error) fallar("leer inversionistas", error);
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return data.map((i) => ({
    id: i.id,
    nombre: i.nombre,
    correo: i.correo,
    organizacion: i.organizacion,
    vinculado: Boolean(i.user_id),
    etapa: i.etapa,
    origen: i.origen,
    montoComprometido: num(i.monto_comprometido),
    montoCerrado: num(i.monto_cerrado),
    accesoActivo: i.acceso_activo,
    puedeDescargar: i.puede_descargar,
    carpetasPermitidas: i.carpetas_permitidas,
    notas: i.notas,
    invitadoAt: i.invitado_at,
    ndaVersion: i.nda_version,
    ndaAceptadoAt: i.nda_aceptado_at,
    createdAt: i.created_at,
  }));
}

export interface Pregunta {
  id: string;
  inversionistaId: string;
  texto: string;
  respuesta: string | null;
  compartida: boolean;
  igualA: string | null;
  createdAt: string;
  respondidaAt: string | null;
}

export async function listarPreguntas(salaId: string): Promise<Pregunta[]> {
  const sb = await clienteUsuario();
  const { data, error } = await sb
    .from("sala_preguntas")
    .select("id, inversionista_id, texto, respuesta, compartida, igual_a, created_at, respondida_at")
    .eq("sala_id", salaId)
    .order("created_at", { ascending: false });
  if (error) fallar("leer preguntas", error);
  return data.map((p) => ({
    id: p.id,
    inversionistaId: p.inversionista_id,
    texto: p.texto,
    respuesta: p.respuesta,
    compartida: p.compartida,
    igualA: p.igual_a,
    createdAt: p.created_at,
    respondidaAt: p.respondida_at,
  }));
}

export interface Vista {
  id: string;
  documentoId: string;
  versionId: string;
  userId: string;
  inversionistaId: string | null;
  tipo: "vista" | "descarga";
  ip: string | null;
  inicio: string;
  segundos: number;
}

export async function listarVistas(salaId: string, limite = 500): Promise<Vista[]> {
  const sb = await clienteUsuario();
  const { data, error } = await sb
    .from("sala_vistas")
    .select("id, documento_id, version_id, user_id, inversionista_id, tipo, ip, inicio, ultimo_latido")
    .eq("sala_id", salaId)
    .order("inicio", { ascending: false })
    .limit(limite);
  if (error) fallar("leer vistas", error);
  return data.map((v) => ({
    id: v.id,
    documentoId: v.documento_id,
    versionId: v.version_id,
    userId: v.user_id,
    inversionistaId: v.inversionista_id,
    tipo: v.tipo,
    ip: v.ip,
    inicio: v.inicio,
    segundos: Math.max(0, Math.round((Date.parse(v.ultimo_latido) - Date.parse(v.inicio)) / 1000)),
  }));
}

export interface EntradaRegistro {
  id: number;
  userId: string | null;
  tipo: string;
  detalle: Record<string, unknown> | null;
  createdAt: string;
}

export async function listarRegistro(salaId: string, limite = 300): Promise<EntradaRegistro[]> {
  const sb = await clienteUsuario();
  const { data, error } = await sb
    .from("sala_registro")
    .select("id, user_id, tipo, detalle, created_at")
    .eq("sala_id", salaId)
    .order("id", { ascending: false })
    .limit(limite);
  if (error) fallar("leer registro", error);
  return data.map((r) => ({ id: r.id, userId: r.user_id, tipo: r.tipo, detalle: r.detalle, createdAt: r.created_at }));
}

/** Nombres del equipo (solo los ve el equipo; para otros roles devuelve vacío). */
export async function nombresEquipo(): Promise<Map<string, string>> {
  const sb = await clienteUsuario();
  const { data } = await sb.from("equipo").select("user_id, nombre");
  return new Map((data ?? []).map((e) => [e.user_id as string, e.nombre as string]));
}

/** Términos de la ronda para el inversionista habilitado (vía función: el inversionista no lee la tabla salas). */
export async function terminosParaInversionista(salaId: string): Promise<{ moneda: string; terminos: TerminosRonda } | null> {
  const sb = await clienteUsuario();
  const { data, error } = await sb.rpc("sala_terminos", { p_sala: salaId });
  if (error) fallar("términos de la ronda", error);
  const f = (data as Record<string, unknown>[] | null)?.[0];
  if (!f) return null;
  return { moneda: String(f.moneda), terminos: terminosDeFila(f) };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";
import { normalizarConfigCalculadora } from "../calculadora";
import { normalizarConfigReparto } from "../reparto";
import { normalizarConfigCotizador, type EstadoPropuesta, type ItemPropuesta, type Modalidad } from "../propuestas";
import type { AlmacenPropuestaPublica, AlmacenPropuestas, DatosPropuesta, Propuesta } from "../tipos";

type R = Record<string, unknown>;
type Err = { message: string } | null;

function ok<T>(contexto: string, r: { data: T | null; error: Err }): T {
  if (r.error) throw new Error(`${contexto}: ${r.error.message}`);
  return r.data as T;
}
function tocada(contexto: string, r: { data: unknown[] | null; error: Err }) {
  if (r.error) throw new Error(`${contexto}: ${r.error.message}`);
  if (!r.data?.length) throw new Error(`${contexto}: no encontrada o sin permiso`);
}

const COLUMNAS =
  "id, numero, empresa_id, contacto_id, titulo, servicio, estado, alcance, condiciones, valida_hasta, cotizador, enviada_at, vista_at, respondida_at, aceptada_nombre, aceptada_rut, aceptada_cargo, motivo_rechazo, created_at, empresas(nombre), contactos(nombre, correo), erp_propuesta_items(orden, descripcion, modalidad, monto_uf, meses, pct_exito)";

const num = (x: unknown) => (x === null || x === undefined ? null : Number(x));

function aPropuesta(p: R): Propuesta {
  const items = ((p.erp_propuesta_items as R[]) ?? [])
    .sort((a, b) => Number(a.orden) - Number(b.orden))
    .map(
      (i): ItemPropuesta => ({
        descripcion: i.descripcion as string,
        modalidad: i.modalidad as Modalidad,
        montoUf: num(i.monto_uf),
        meses: num(i.meses),
        pctExito: num(i.pct_exito),
      }),
    );
  const contacto = p.contactos as { nombre: string; correo: string } | null;
  return {
    id: p.id as string,
    numero: p.numero as number,
    empresaId: p.empresa_id as string,
    empresa: (p.empresas as { nombre: string } | null)?.nombre ?? "—",
    contactoId: (p.contacto_id as string) ?? null,
    contacto: contacto ? { nombre: contacto.nombre, correo: contacto.correo } : null,
    titulo: p.titulo as string,
    servicio: (p.servicio as string) ?? null,
    estado: p.estado as EstadoPropuesta,
    alcance: (p.alcance as string) ?? null,
    condiciones: (p.condiciones as string) ?? null,
    validaHasta: (p.valida_hasta as string) ?? null,
    cotizador: p.cotizador ?? null,
    items,
    enviadaAt: (p.enviada_at as string) ?? null,
    vistaAt: (p.vista_at as string) ?? null,
    respondidaAt: (p.respondida_at as string) ?? null,
    aceptada: p.aceptada_nombre
      ? { nombre: p.aceptada_nombre as string, rut: (p.aceptada_rut as string) ?? "", cargo: (p.aceptada_cargo as string) ?? null }
      : null,
    motivoRechazo: (p.motivo_rechazo as string) ?? null,
    createdAt: p.created_at as string,
  };
}

const filasItems = (propuestaId: string, items: ItemPropuesta[]) =>
  items.map((i, orden) => ({
    propuesta_id: propuestaId,
    orden,
    descripcion: i.descripcion,
    modalidad: i.modalidad,
    monto_uf: i.modalidad === "exito" ? null : i.montoUf,
    meses: i.modalidad === "mensual" ? i.meses : null,
    pct_exito: i.modalidad === "exito" ? i.pctExito : null,
  }));

const cabecera = (d: Omit<DatosPropuesta, "empresaId">) => ({
  contacto_id: d.contactoId,
  titulo: d.titulo,
  servicio: d.servicio,
  alcance: d.alcance,
  condiciones: d.condiciones,
  valida_hasta: d.validaHasta,
  cotizador: d.cotizador ?? null,
});

async function leer(sb: SupabaseClient, id: string) {
  const { data } = await sb.from("erp_propuestas").select(COLUMNAS).eq("id", id).maybeSingle();
  return data ? aPropuesta(data as R) : null;
}

/** erp_config.config: parámetros del cotizador; bajo `calculadora`, la calculadora de precios; bajo `reparto`, el reparto de ingresos. */
async function leerConfig(): Promise<R> {
  const sb = await clienteUsuario();
  const { data } = await sb.from("erp_config").select("config").eq("id", 1).maybeSingle();
  const c = data?.config;
  return c && typeof c === "object" ? (c as R) : {};
}

async function escribirConfig(config: R, autorId: string, contexto: string) {
  const sb = await clienteUsuario();
  tocada(contexto, await sb.from("erp_config").update({ config, updated_by: autorId, updated_at: new Date().toISOString() }).eq("id", 1).select("id"));
}

export const almacenPropuestasSupabase: AlmacenPropuestas = {
  async config() {
    return normalizarConfigCotizador(await leerConfig());
  },
  async guardarConfig(config, autorId) {
    // Conserva la calculadora y el reparto, que viven en el mismo JSON.
    const { calculadora, reparto } = await leerConfig();
    await escribirConfig({ ...config, calculadora, reparto }, autorId, "guardar parámetros");
  },
  async calculadora() {
    return normalizarConfigCalculadora((await leerConfig()).calculadora);
  },
  async guardarCalculadora(calculadora, autorId) {
    await escribirConfig({ ...(await leerConfig()), calculadora }, autorId, "guardar la calculadora");
  },
  async reparto() {
    return normalizarConfigReparto((await leerConfig()).reparto);
  },
  async guardarReparto(reparto, autorId) {
    await escribirConfig({ ...(await leerConfig()), reparto }, autorId, "guardar el reparto");
  },
  async listar({ empresaId }) {
    const sb = await clienteUsuario();
    let q = sb.from("erp_propuestas").select(COLUMNAS).order("created_at", { ascending: false }).limit(500);
    if (empresaId) q = q.eq("empresa_id", empresaId);
    return ok("leer propuestas", await q).map((p) => aPropuesta(p as R));
  },
  async obtener(id) {
    return leer(await clienteUsuario(), id);
  },
  async crear(d) {
    const sb = await clienteUsuario();
    const fila = ok<{ id: string }>("crear propuesta", await sb.from("erp_propuestas").insert({ empresa_id: d.empresaId, ...cabecera(d) }).select("id").single());
    if (d.items.length) ok("guardar ítems", await sb.from("erp_propuesta_items").insert(filasItems(fila.id, d.items)));
    return fila.id;
  },
  async guardar(id, d) {
    const sb = await clienteUsuario();
    tocada("guardar propuesta", await sb.from("erp_propuestas").update(cabecera(d)).eq("id", id).eq("estado", "borrador").select("id"));
    ok("guardar ítems", await sb.from("erp_propuesta_items").delete().eq("propuesta_id", id));
    if (d.items.length) ok("guardar ítems", await sb.from("erp_propuesta_items").insert(filasItems(id, d.items)));
  },
  async marcarEnviada(id, tokenHash, validaHasta) {
    const sb = await clienteUsuario();
    tocada(
      "enviar propuesta",
      await sb
        .from("erp_propuestas")
        .update({ estado: "enviada", token_hash: tokenHash, enviada_at: new Date().toISOString(), valida_hasta: validaHasta })
        .eq("id", id)
        .in("estado", ["borrador", "enviada"])
        .select("id"),
    );
  },
  async volverABorrador(id) {
    const sb = await clienteUsuario();
    tocada(
      "volver a borrador",
      await sb.from("erp_propuestas").update({ estado: "borrador", token_hash: null, enviada_at: null }).eq("id", id).eq("estado", "enviada").select("id"),
    );
  },
  async registrarRespuesta(id, acepta, motivo) {
    const sb = await clienteUsuario();
    tocada(
      "registrar respuesta",
      await sb
        .from("erp_propuestas")
        .update({ estado: acepta ? "aceptada" : "rechazada", respondida_at: new Date().toISOString(), motivo_rechazo: acepta ? null : motivo })
        .eq("id", id)
        .in("estado", ["borrador", "enviada"])
        .select("id"),
    );
  },
  async borrar(id) {
    const sb = await clienteUsuario();
    tocada("borrar propuesta", await sb.from("erp_propuestas").delete().eq("id", id).select("id"));
  },
};

export const almacenPropuestaPublicaSupabase: AlmacenPropuestaPublica = {
  async obtener(id, tokenHash) {
    const svc = clienteServicio();
    const { data } = await svc.from("erp_propuestas").select(`${COLUMNAS}, token_hash`).eq("id", id).maybeSingle();
    if (!data || !data.token_hash || data.token_hash !== tokenHash) return null;
    if (!data.vista_at && data.estado === "enviada") {
      await svc.from("erp_propuestas").update({ vista_at: new Date().toISOString() }).eq("id", id);
    }
    return aPropuesta(data as R);
  },
  async responder(d) {
    const svc = clienteServicio();
    const { data, error } = await svc.rpc("erp_responder_propuesta", {
      p_propuesta: d.id,
      p_token_hash: d.tokenHash,
      p_acepta: d.acepta,
      p_nombre: d.nombre,
      p_rut: d.rut,
      p_cargo: d.cargo ?? "",
      p_motivo: d.motivo ?? "",
      p_ip: d.ip ?? "",
    });
    if (error) throw new Error(error.message);
    return data as string;
  },
};

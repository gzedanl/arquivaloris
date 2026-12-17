import "server-only";
import { normalizarConfig, type ConfigPuntaje, type Respuestas, type Resultado } from "@/lib/diagnostico/puntaje";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";
import { entorno } from "@/lib/entorno";
import type { AlmacenPanel, AlmacenPublico, DiagnosticoGuardado, EstadoComercial, FilaProspecto } from "./tipos";

function fallar(contexto: string, error: { message: string } | null): never {
  throw new Error(`${contexto}: ${error?.message ?? "error desconocido"}`);
}

interface FilaDiag {
  id: string;
  empresa_id: string | null;
  respuestas: Respuestas;
  indices: Resultado["indices"];
  puntaje_financiable: number;
  puntaje_operable: number;
  brechas: Resultado["brechas"];
  recomendaciones: Resultado["recomendaciones"];
  calificado: boolean;
  created_at: string;
  informe_enviado_at: string | null;
}
const COLUMNAS_DIAG =
  "id, empresa_id, respuestas, indices, puntaje_financiable, puntaje_operable, brechas, recomendaciones, calificado, created_at, informe_enviado_at";

const aGuardado = (d: FilaDiag): DiagnosticoGuardado => ({
  id: d.id,
  empresaId: d.empresa_id,
  respuestas: d.respuestas,
  resultado: {
    indices: d.indices,
    puntajes: { financiable: d.puntaje_financiable, operable: d.puntaje_operable },
    brechas: d.brechas,
    recomendaciones: d.recomendaciones,
    calificado: d.calificado,
  },
  createdAt: d.created_at,
  informeEnviadoAt: d.informe_enviado_at,
});

async function leerConfig(cliente: ReturnType<typeof clienteServicio>): Promise<ConfigPuntaje> {
  const { data } = await cliente.from("config_puntaje").select("config").eq("id", 1).maybeSingle();
  return normalizarConfig(data?.config);
}

export const almacenPublicoSupabase: AlmacenPublico = {
  async obtenerConfig() {
    return leerConfig(clienteServicio());
  },
  async guardarDiagnostico(d) {
    const { data, error } = await clienteServicio()
      .from("diagnosticos")
      .insert({
        token_hash: d.tokenHash,
        version_preguntas: d.versionPreguntas,
        respuestas: d.respuestas,
        indices: d.resultado.indices,
        puntaje_financiable: d.resultado.puntajes.financiable,
        puntaje_operable: d.resultado.puntajes.operable,
        brechas: d.resultado.brechas,
        recomendaciones: d.resultado.recomendaciones,
        calificado: d.resultado.calificado,
        config_usada: d.config,
        origen: d.origen,
      })
      .select("id")
      .single();
    if (error || !data) fallar("guardar diagnóstico", error);
    return data.id as string;
  },
  async obtenerDiagnosticoConToken(id, tokenHash) {
    const { data } = await clienteServicio()
      .from("diagnosticos")
      .select(COLUMNAS_DIAG)
      .eq("id", id)
      .eq("token_hash", tokenHash)
      .maybeSingle<FilaDiag>();
    return data ? aGuardado(data) : null;
  },
  async capturarProspecto({ diagnosticoId, prospecto, consentimientoVersion }) {
    const { data, error } = await clienteServicio().rpc("capturar_prospecto", {
      p_diagnostico: diagnosticoId,
      p_nombre: prospecto.nombre,
      p_correo: prospecto.correo,
      p_telefono: prospecto.telefono,
      p_cargo: prospecto.cargo ?? "",
      p_empresa: prospecto.empresa,
      p_rut: prospecto.rut ?? "",
      p_consentimiento_version: consentimientoVersion,
    });
    if (error) fallar("capturar prospecto", error);
    return { empresaId: data as string };
  },
  async marcarInformeEnviado(id) {
    const { error } = await clienteServicio()
      .from("diagnosticos")
      .update({ informe_enviado_at: new Date().toISOString() })
      .eq("id", id);
    if (error) fallar("marcar informe", error);
  },
  async registrarEvento(tipo, d = {}) {
    await clienteServicio()
      .from("eventos")
      .insert({ tipo, sesion: d.sesion ?? null, diagnostico_id: d.diagnosticoId ?? null, origen: d.origen ?? null });
  },
  async correosAviso() {
    const { data } = await clienteServicio().from("equipo").select("correo").eq("recibe_avisos", true).eq("activo", true);
    const correos = (data ?? []).map((r) => r.correo as string);
    return correos.length ? correos : entorno.correosAviso;
  },
};

interface FilaEmpresa {
  id: string;
  nombre: string;
  rut: string | null;
  rubro: string | null;
  tramo_ventas: string | null;
  tramo_clientes: string | null;
  sistema: string | null;
  estado_comercial: EstadoComercial;
  calificado: boolean;
  notas: string | null;
  created_at: string;
  contactos: { nombre: string; correo: string; telefono: string | null; cargo: string | null; created_at: string }[];
  diagnosticos: { id: string; puntaje_financiable: number; puntaje_operable: number; created_at: string }[];
}

function aFila(e: FilaEmpresa): FilaProspecto {
  const c = [...e.contactos].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const d = [...e.diagnosticos].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return {
    empresaId: e.id,
    empresa: e.nombre,
    rubro: e.rubro,
    tramoVentas: e.tramo_ventas,
    tramoClientes: e.tramo_clientes,
    sistema: e.sistema,
    estado: e.estado_comercial,
    calificado: e.calificado,
    contacto: c ? { nombre: c.nombre, correo: c.correo, telefono: c.telefono, cargo: c.cargo } : null,
    puntajeFinanciable: d?.puntaje_financiable ?? null,
    puntajeOperable: d?.puntaje_operable ?? null,
    diagnosticoId: d?.id ?? null,
    fecha: e.created_at,
  };
}

const COLUMNAS_EMPRESA =
  "id, nombre, rut, rubro, tramo_ventas, tramo_clientes, sistema, estado_comercial, calificado, notas, created_at, contactos(nombre, correo, telefono, cargo, created_at), diagnosticos(id, puntaje_financiable, puntaje_operable, created_at)";

export const almacenPanelSupabase: AlmacenPanel = {
  async listarProspectos() {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("empresas").select(COLUMNAS_EMPRESA).order("created_at", { ascending: false }).limit(500);
    if (error) fallar("listar prospectos", error);
    return (data as unknown as FilaEmpresa[]).map(aFila);
  },
  async detalleProspecto(empresaId) {
    const sb = await clienteUsuario();
    const { data: e } = await sb.from("empresas").select(COLUMNAS_EMPRESA).eq("id", empresaId).maybeSingle();
    if (!e) return null;
    const [{ data: diags }, { data: act }] = await Promise.all([
      sb.from("diagnosticos").select(COLUMNAS_DIAG).eq("empresa_id", empresaId).order("created_at", { ascending: false }),
      sb.from("actividad_empresa").select("tipo, detalle, created_at, user_id").eq("empresa_id", empresaId).order("created_at", { ascending: false }).limit(50),
    ]);
    const { data: equipo } = await sb.from("equipo").select("user_id, nombre");
    const nombres = new Map((equipo ?? []).map((x) => [x.user_id as string, x.nombre as string]));
    const emp = e as unknown as FilaEmpresa;
    return {
      ...aFila(emp),
      notas: emp.notas,
      rut: emp.rut,
      diagnosticos: ((diags ?? []) as FilaDiag[]).map(aGuardado),
      actividad: (act ?? []).map((a) => ({
        tipo: a.tipo as string,
        detalle: a.detalle,
        fecha: a.created_at as string,
        autor: a.user_id ? (nombres.get(a.user_id as string) ?? null) : null,
      })),
    };
  },
  async actualizarProspecto(empresaId, cambios) {
    const sb = await clienteUsuario();
    const { data: claims } = await sb.auth.getClaims();
    const uid = claims?.claims.sub;
    const { data: antes } = await sb.from("empresas").select("estado_comercial").eq("id", empresaId).maybeSingle();
    const upd: Record<string, unknown> = {};
    if (cambios.estado) upd.estado_comercial = cambios.estado;
    if (cambios.notas !== undefined) upd.notas = cambios.notas;
    const { error } = await sb.from("empresas").update(upd).eq("id", empresaId);
    if (error) fallar("actualizar prospecto", error);
    if (cambios.estado && antes && antes.estado_comercial !== cambios.estado) {
      await sb.from("actividad_empresa").insert({
        empresa_id: empresaId,
        user_id: uid,
        tipo: "estado",
        detalle: { de: antes.estado_comercial, a: cambios.estado },
      });
    }
  },
  async metricas(dias) {
    const sb = await clienteUsuario();
    const desde = new Date(Date.now() - dias * 864e5).toISOString();
    const contar = async (tipo: string) => {
      const { count } = await sb.from("eventos").select("id", { count: "exact", head: true }).eq("tipo", tipo).gte("created_at", desde);
      return count ?? 0;
    };
    const [visitas, inicios, completados, informes, reunionesRes] = await Promise.all([
      contar("visita"),
      contar("inicio"),
      contar("completado"),
      contar("informe_enviado"),
      sb.from("empresas").select("id", { count: "exact", head: true }).in("estado_comercial", ["reunion", "propuesta", "cliente"]).gte("created_at", desde),
    ]);
    return { desde, visitas, inicios, completados, informes, reuniones: reunionesRes.count ?? 0 };
  },
  async obtenerConfig() {
    const sb = await clienteUsuario();
    const { data } = await sb.from("config_puntaje").select("config").eq("id", 1).maybeSingle();
    return normalizarConfig(data?.config);
  },
  async guardarConfig(config) {
    const sb = await clienteUsuario();
    const { data: claims } = await sb.auth.getClaims();
    const { data, error } = await sb
      .from("config_puntaje")
      .update({ config, updated_by: claims?.claims.sub, updated_at: new Date().toISOString() })
      .eq("id", 1)
      .select("id");
    if (error) fallar("guardar configuración", error);
    if (!data?.length) throw new Error("Solo un administrador puede cambiar los pesos.");
  },
  async esAdmin() {
    const sb = await clienteUsuario();
    const { data: claims } = await sb.auth.getClaims();
    const uid = claims?.claims.sub;
    if (!uid) return false;
    const { data } = await sb.from("equipo").select("rol").eq("user_id", uid).maybeSingle();
    return data?.rol === "admin";
  },
};

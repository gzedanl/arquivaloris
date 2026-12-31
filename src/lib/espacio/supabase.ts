import "server-only";
import { clienteUsuario } from "@/lib/supabase/clientes";
import type { EstadoRequerimiento } from "@/lib/erp/mesa";
import { EJES, type Eje } from "./ejes";
import type { AlmacenEspacio, EspacioCliente } from "./tipos";

type Err = { message: string } | null;
function ok<T>(contexto: string, r: { data: T | null; error: Err }): T {
  if (r.error) throw new Error(`${contexto}: ${r.error.message}`);
  return r.data as T;
}
function tocada(contexto: string, r: { data: unknown[] | null; error: Err }) {
  if (r.error) throw new Error(`${contexto}: ${r.error.message}`);
  if (!r.data?.length) throw new Error(`${contexto}: no encontrado o sin permiso`);
}

/** Corre con la sesión de quien navega: las políticas de la base deciden qué se ve. */
export const almacenEspacioSupabase: AlmacenEspacio = {
  async espacio(empresaId) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.rpc("ws_mi_espacio", { p_empresa: empresaId });
    if (error) {
      if (/sin acceso/.test(error.message)) return null;
      throw new Error(`leer el espacio: ${error.message}`);
    }
    if (!data) return null;
    const e = data as EspacioCliente;
    return { ...e, ejes: e.ejes.filter((x) => (EJES as readonly string[]).includes(x.eje)) };
  },

  async entregar(requerimientoId, enlace) {
    const sb = await clienteUsuario();
    ok("entregar", await sb.rpc("ws_entregar", { p_requerimiento: requerimientoId, p_enlace: enlace }));
  },

  async ejes(empresaId) {
    const sb = await clienteUsuario();
    const filas = ok("leer los ejes", await sb.from("ws_ejes").select("eje, puntaje, hallazgo, publicado").eq("empresa_id", empresaId)) as {
      eje: Eje;
      puntaje: number | null;
      hallazgo: string | null;
      publicado: boolean;
    }[];
    return EJES.map((eje) => {
      const f = filas.find((x) => x.eje === eje);
      return { eje, puntaje: f?.puntaje ?? null, hallazgo: f?.hallazgo ?? null, publicado: f?.publicado ?? false };
    });
  },

  async guardarEje(empresaId, d) {
    const sb = await clienteUsuario();
    const fila = { puntaje: d.puntaje, hallazgo: d.hallazgo, publicado: d.publicado };
    const cambio = ok("guardar el eje", await sb.from("ws_ejes").update(fila).eq("empresa_id", empresaId).eq("eje", d.eje).select("eje")) as unknown[];
    if (cambio.length) return;
    ok("guardar el eje", await sb.from("ws_ejes").insert({ empresa_id: empresaId, eje: d.eje, ...fila }));
  },

  async acuerdos(empresaId) {
    const sb = await clienteUsuario();
    const filas = ok(
      "leer los acuerdos",
      await sb.from("ws_acuerdos").select("id, fecha, texto, visible_cliente").eq("empresa_id", empresaId).order("fecha", { ascending: false }).order("created_at", { ascending: false }),
    ) as { id: string; fecha: string; texto: string; visible_cliente: boolean }[];
    return filas.map((f) => ({ id: f.id, fecha: f.fecha, texto: f.texto, visibleCliente: f.visible_cliente }));
  },

  async agregarAcuerdo(empresaId, d) {
    const sb = await clienteUsuario();
    ok("agregar el acuerdo", await sb.from("ws_acuerdos").insert({ empresa_id: empresaId, fecha: d.fecha, texto: d.texto, visible_cliente: d.visibleCliente }));
  },

  async cambiarAcuerdo(id, visibleCliente) {
    const sb = await clienteUsuario();
    tocada("cambiar el acuerdo", await sb.from("ws_acuerdos").update({ visible_cliente: visibleCliente }).eq("id", id).select("id"));
  },

  async borrarAcuerdo(id) {
    const sb = await clienteUsuario();
    tocada("borrar el acuerdo", await sb.from("ws_acuerdos").delete().eq("id", id).select("id"));
  },

  async requerimientos(empresaId) {
    const sb = await clienteUsuario();
    const filas = ok(
      "leer los requerimientos",
      await sb
        .from("mesa_requerimientos")
        .select("id, codigo, descripcion, estado, visible_cliente, archivado, erp_encargos!inner(nombre, empresa_id)")
        .eq("erp_encargos.empresa_id", empresaId)
        .order("codigo"),
    ) as unknown as {
      id: string;
      codigo: string;
      descripcion: string;
      estado: EstadoRequerimiento;
      visible_cliente: boolean;
      archivado: boolean;
      erp_encargos: { nombre: string } | { nombre: string }[];
    }[];
    return filas.map((f) => ({
      id: f.id,
      codigo: f.codigo,
      descripcion: f.descripcion,
      estado: f.estado,
      encargo: (Array.isArray(f.erp_encargos) ? f.erp_encargos[0]?.nombre : f.erp_encargos?.nombre) ?? "",
      visibleCliente: f.visible_cliente,
      archivado: f.archivado,
    }));
  },

  async mostrarRequerimiento(id, visible) {
    const sb = await clienteUsuario();
    tocada("cambiar la visibilidad", await sb.from("mesa_requerimientos").update({ visible_cliente: visible }).eq("id", id).select("id"));
  },
};

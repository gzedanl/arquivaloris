import "server-only";
import { invitarPorCorreo } from "@/lib/sala/invitar";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { servicioPorId, type RolAcceso, type ServicioId } from "./catalogo";
import type { AlmacenServicios, EmpresaPortada, PersonaCliente, ServicioEmpresa } from "./tipos";

function fallar(contexto: string, error: { message: string } | null): never {
  throw new Error(`${contexto}: ${error?.message ?? "error desconocido"}`);
}

async function darAcceso(empresaId: string, userId: string, servicio: ServicioId, rol: RolAcceso) {
  const sb = await clienteUsuario();
  const { error } = await sb.rpc("srv_dar_acceso", { p_empresa: empresaId, p_user: userId, p_servicio: servicio, p_rol: rol });
  if (error) fallar("dar acceso", error);
}

export const almacenServiciosSupabase: AlmacenServicios = {
  async listar(empresaId) {
    const sb = await clienteUsuario();
    let q = sb.from("srv_servicios_empresa").select("empresa_id, servicio, estado, inicio, cuota_uf, enlace");
    if (empresaId) q = q.eq("empresa_id", empresaId);
    const { data, error } = await q;
    if (error) fallar("leer servicios", error);
    return (data ?? []).map((s) => ({
      empresaId: s.empresa_id as string,
      servicio: s.servicio as ServicioId,
      estado: s.estado as ServicioEmpresa["estado"],
      inicio: s.inicio as string,
      cuotaUf: s.cuota_uf === null ? null : Number(s.cuota_uf),
      enlace: s.enlace as string | null,
    }));
  },

  async guardar(empresaId, servicio, d) {
    const sb = await clienteUsuario();
    const fila = { estado: d.estado, inicio: d.inicio, cuota_uf: d.cuotaUf, enlace: d.enlace };
    const { data, error } = await sb
      .from("srv_servicios_empresa")
      .update(fila)
      .eq("empresa_id", empresaId)
      .eq("servicio", servicio)
      .select("servicio");
    if (error) fallar("guardar servicio", error);
    if (data?.length) return;
    const { error: e2 } = await sb.from("srv_servicios_empresa").insert({ empresa_id: empresaId, servicio, ...fila });
    if (e2) fallar("activar servicio", e2);
  },

  async solicitudes(empresaId) {
    const sb = await clienteUsuario();
    let q = sb.from("srv_solicitudes").select("id, empresa_id, servicio, created_at").is("atendida_at", null).order("created_at");
    if (empresaId) q = q.eq("empresa_id", empresaId);
    const { data, error } = await q;
    if (error) fallar("leer solicitudes", error);
    return (data ?? []).map((s) => ({
      id: s.id as string,
      empresaId: s.empresa_id as string,
      servicio: s.servicio as ServicioId,
      fecha: s.created_at as string,
    }));
  },

  async descartarSolicitud(id) {
    const sb = await clienteUsuario();
    const { error } = await sb.from("srv_solicitudes").update({ atendida_at: new Date().toISOString() }).eq("id", id);
    if (error) fallar("cerrar solicitud", error);
  },

  async personas(empresaId) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.rpc("srv_personas", { p_empresa: empresaId });
    if (error) fallar("leer personas", error);
    const personas = new Map<string, PersonaCliente>();
    for (const f of (data ?? []) as { user_id: string; correo: string; servicio: ServicioId | null; rol: RolAcceso | null }[]) {
      const p = personas.get(f.user_id) ?? { userId: f.user_id, correo: f.correo, accesos: {} };
      if (f.servicio && f.rol) p.accesos[f.servicio] = f.rol;
      personas.set(f.user_id, p);
    }
    return [...personas.values()];
  },

  async invitar(p) {
    // Crear la cuenta requiere el servidor; la acción ya verificó que quien llama es del equipo.
    const nombres = p.servicios.map((s) => servicioPorId(s)!.nombre);
    const inv = await invitarPorCorreo({
      correo: p.correo,
      nombre: p.nombre,
      siguiente: "/cliente",
      asunto: `Arquivaloris: tus servicios de ${p.empresa}`,
      parrafos: [`Arquivaloris te dio acceso a los servicios de ${p.empresa}: ${nombres.join(", ")}.`],
      boton: "Ver mis servicios",
      ingreso: "/cliente/ingresar",
    });
    for (const s of p.servicios) await darAcceso(p.empresaId, inv.userId, s, p.rol);
    return inv.mensaje;
  },

  async cambiarAcceso(empresaId, userId, servicio, rol) {
    if (rol) return darAcceso(empresaId, userId, servicio, rol);
    const sb = await clienteUsuario();
    const { error } = await sb.rpc("srv_quitar_acceso", { p_empresa: empresaId, p_user: userId, p_servicio: servicio });
    if (error) fallar("quitar acceso", error);
  },

  async portada() {
    const sb = await clienteUsuario();
    const { data, error } = await sb.rpc("srv_mi_portada");
    if (error) fallar("leer mis servicios", error);
    return (data ?? []) as EmpresaPortada[];
  },

  async solicitar(empresaId, servicio) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.rpc("srv_solicitar", { p_empresa: empresaId, p_servicio: servicio });
    if (error) fallar("solicitar servicio", error);
    return data as boolean;
  },

  async rol(empresaId, servicio) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.rpc("srv_mi_rol", { p_empresa: empresaId, p_servicio: servicio });
    if (error) fallar("leer mi acceso", error);
    return (data as RolAcceso | null) ?? null;
  },
};

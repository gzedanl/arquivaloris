import "server-only";
import { clienteUsuario } from "@/lib/supabase/clientes";
import type { EstadoComercial } from "@/lib/datos/tipos";
import type { AlmacenErp, Cita, EstadoCita, FilaPipeline, Persona, Tarea, TipoTarea } from "../tipos";

function fallar(contexto: string, error: { message: string } | null): never {
  throw new Error(`${contexto}: ${error?.message ?? "error desconocido"}`);
}

function ok<T>(contexto: string, r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) fallar(contexto, r.error);
  return r.data as T;
}

/** Exige que la operación haya tocado al menos una fila (si no, RLS la filtró). */
function tocada(contexto: string, r: { data: unknown[] | null; error: { message: string } | null }) {
  if (r.error) fallar(contexto, r.error);
  if (!r.data?.length) throw new Error(`${contexto}: no encontrado o sin permiso`);
}

interface FilaEmpresa {
  id: string;
  nombre: string;
  rut: string | null;
  rubro: string | null;
  estado_comercial: EstadoComercial;
  calificado: boolean;
  origen: string | null;
  notas: string | null;
  responsable_id: string | null;
  valor_estimado_uf: number | string | null;
  servicio_interes: string | null;
  motivo_descarte: string | null;
  created_at: string;
  contactos: { id: string; nombre: string; correo: string; telefono: string | null; cargo: string | null; created_at: string }[];
  diagnosticos: { puntaje_financiable: number; puntaje_operable: number; created_at: string }[];
}

const COLUMNAS =
  "id, nombre, rut, rubro, estado_comercial, calificado, origen, notas, responsable_id, valor_estimado_uf, servicio_interes, motivo_descarte, created_at, contactos(id, nombre, correo, telefono, cargo, created_at), diagnosticos(puntaje_financiable, puntaje_operable, created_at)";

async function mapaEquipo(): Promise<Map<string, string>> {
  const sb = await clienteUsuario();
  const { data } = await sb.from("equipo").select("user_id, nombre");
  return new Map((data ?? []).map((x) => [x.user_id as string, x.nombre as string]));
}

const persona = (id: string | null, nombres: Map<string, string>): Persona | null =>
  id ? { id, nombre: nombres.get(id) ?? "—" } : null;

function aFila(e: FilaEmpresa, nombres: Map<string, string>): FilaPipeline {
  const contactos = [...e.contactos].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const d = [...e.diagnosticos].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return {
    empresaId: e.id,
    nombre: e.nombre,
    rubro: e.rubro,
    estado: e.estado_comercial,
    calificado: e.calificado,
    origen: e.origen,
    responsable: persona(e.responsable_id, nombres),
    valorEstimadoUf: e.valor_estimado_uf === null ? null : Number(e.valor_estimado_uf),
    servicioInteres: e.servicio_interes,
    contacto: contactos[0]?.nombre ?? null,
    puntajeMenor: d ? Math.min(d.puntaje_financiable, d.puntaje_operable) : null,
    creadaAt: e.created_at,
  };
}

type R = Record<string, unknown>;
const COL_TAREA = "id, empresa_id, titulo, detalle, tipo, vence, asignado_id, hecha_at, empresas(nombre)";
const aTarea = (t: R, nombres: Map<string, string>): Tarea => ({
  id: t.id as string,
  empresaId: (t.empresa_id as string) ?? null,
  empresa: ((t.empresas as { nombre: string } | null)?.nombre) ?? null,
  titulo: t.titulo as string,
  detalle: (t.detalle as string) ?? null,
  tipo: t.tipo as TipoTarea,
  vence: t.vence as string,
  asignado: persona((t.asignado_id as string) ?? null, nombres),
  hechaAt: (t.hecha_at as string) ?? null,
});
const COL_CITA = "id, empresa_id, titulo, inicio, duracion_min, lugar, notas, estado, resultado, empresas(nombre)";
const aCita = (c: R): Cita => ({
  id: c.id as string,
  empresaId: (c.empresa_id as string) ?? null,
  empresa: ((c.empresas as { nombre: string } | null)?.nombre) ?? null,
  titulo: c.titulo as string,
  inicio: c.inicio as string,
  duracionMin: c.duracion_min as number,
  lugar: (c.lugar as string) ?? null,
  notas: (c.notas as string) ?? null,
  estado: c.estado as EstadoCita,
  resultado: (c.resultado as string) ?? null,
});

export const almacenErpSupabase: AlmacenErp = {
  async equipo() {
    const sb = await clienteUsuario();
    const data = ok("leer equipo", await sb.from("equipo").select("user_id, nombre").eq("activo", true).order("nombre"));
    return data.map((x) => ({ id: x.user_id as string, nombre: x.nombre as string }));
  },

  async pipeline() {
    const sb = await clienteUsuario();
    const [r, nombres] = await Promise.all([
      sb.from("empresas").select(COLUMNAS).order("created_at", { ascending: false }).limit(1000),
      mapaEquipo(),
    ]);
    return ok("leer pipeline", r as { data: FilaEmpresa[] | null; error: { message: string } | null }).map((e) => aFila(e, nombres));
  },

  async ficha(empresaId) {
    const sb = await clienteUsuario();
    const { data: e } = await sb.from("empresas").select(COLUMNAS).eq("id", empresaId).maybeSingle();
    if (!e) return null;
    const emp = e as unknown as FilaEmpresa;
    const [nombres, act, tareas, citas, tablero, salas] = await Promise.all([
      mapaEquipo(),
      sb.from("actividad_empresa").select("tipo, detalle, created_at, user_id").eq("empresa_id", empresaId).order("created_at", { ascending: false }).limit(100),
      sb.from("erp_tareas").select(COL_TAREA).eq("empresa_id", empresaId).order("vence"),
      sb.from("erp_citas").select(COL_CITA).eq("empresa_id", empresaId).order("inicio", { ascending: false }),
      sb.from("tmc_tableros").select("empresa_id").eq("empresa_id", empresaId).maybeSingle(),
      sb.from("salas").select("id, nombre, estado").eq("empresa_id", empresaId),
    ]);
    return {
      ...aFila(emp, nombres),
      rut: emp.rut,
      notas: emp.notas,
      motivoDescarte: emp.motivo_descarte,
      contactos: [...emp.contactos]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map(({ id, nombre, correo, telefono, cargo }) => ({ id, nombre, correo, telefono, cargo })),
      actividad: (act.data ?? []).map((a) => ({
        tipo: a.tipo as string,
        detalle: a.detalle,
        fecha: a.created_at as string,
        autor: a.user_id ? (nombres.get(a.user_id as string) ?? null) : null,
      })),
      tareas: ok("leer tareas", tareas).map((t) => aTarea(t as R, nombres)),
      citas: ok("leer citas", citas).map((c) => aCita(c as R)),
      tieneDiagnostico: emp.diagnosticos.length > 0,
      tieneTablero: Boolean(tablero.data),
      salas: (salas.data ?? []) as { id: string; nombre: string; estado: string }[],
    };
  },

  async crearEmpresa(d, autorId) {
    const sb = await clienteUsuario();
    const fila = ok<{ id: string }>(
      "crear empresa",
      await sb
        .from("empresas")
        .insert({
          nombre: d.nombre,
          rut: d.rut,
          rubro: d.rubro,
          origen: d.origen,
          responsable_id: d.responsableId,
          valor_estimado_uf: d.valorEstimadoUf,
          servicio_interes: d.servicioInteres,
        })
        .select("id")
        .single(),
    );
    if (d.contacto) {
      ok("crear contacto", await sb.from("contactos").insert({ empresa_id: fila.id, ...d.contacto }));
    }
    await sb.from("actividad_empresa").insert({ empresa_id: fila.id, user_id: autorId, tipo: "creada", detalle: { origen: d.origen } });
    return fila.id as string;
  },

  async actualizarEmpresa(empresaId, c) {
    const sb = await clienteUsuario();
    const upd: R = {};
    if (c.nombre !== undefined) upd.nombre = c.nombre;
    if (c.rut !== undefined) upd.rut = c.rut;
    if (c.rubro !== undefined) upd.rubro = c.rubro;
    if (c.origen !== undefined) upd.origen = c.origen;
    if (c.responsableId !== undefined) upd.responsable_id = c.responsableId;
    if (c.valorEstimadoUf !== undefined) upd.valor_estimado_uf = c.valorEstimadoUf;
    if (c.servicioInteres !== undefined) upd.servicio_interes = c.servicioInteres;
    if (c.motivoDescarte !== undefined) upd.motivo_descarte = c.motivoDescarte;
    tocada("actualizar empresa", await sb.from("empresas").update(upd).eq("id", empresaId).select("id"));
  },

  async guardarContacto(empresaId, c) {
    const sb = await clienteUsuario();
    const datos = { nombre: c.nombre, correo: c.correo, telefono: c.telefono, cargo: c.cargo };
    if (c.id) {
      tocada("guardar contacto", await sb.from("contactos").update(datos).eq("id", c.id).eq("empresa_id", empresaId).select("id"));
    } else {
      ok("crear contacto", await sb.from("contactos").insert({ empresa_id: empresaId, ...datos }));
    }
  },

  async borrarContacto(contactoId) {
    const sb = await clienteUsuario();
    tocada("borrar contacto", await sb.from("contactos").delete().eq("id", contactoId).select("id"));
  },

  async registrarInteraccion(empresaId, tipo, texto, autorId) {
    const sb = await clienteUsuario();
    ok("registrar interacción", await sb.from("actividad_empresa").insert({ empresa_id: empresaId, user_id: autorId, tipo, detalle: { texto } }));
  },

  async tareas({ empresaId, pendientes }) {
    const sb = await clienteUsuario();
    let q = sb.from("erp_tareas").select(COL_TAREA).order("vence").limit(1000);
    if (empresaId) q = q.eq("empresa_id", empresaId);
    if (pendientes) q = q.is("hecha_at", null);
    const [r, nombres] = await Promise.all([q, mapaEquipo()]);
    return ok("leer tareas", r).map((t) => aTarea(t as R, nombres));
  },

  async crearTarea(t) {
    const sb = await clienteUsuario();
    ok(
      "crear tarea",
      await sb.from("erp_tareas").insert({
        empresa_id: t.empresaId,
        titulo: t.titulo,
        detalle: t.detalle,
        tipo: t.tipo,
        vence: t.vence,
        asignado_id: t.asignadoId,
      }),
    );
  },

  async marcarTarea(tareaId, hecha) {
    const sb = await clienteUsuario();
    tocada(
      "marcar tarea",
      await sb.from("erp_tareas").update({ hecha_at: hecha ? new Date().toISOString() : null }).eq("id", tareaId).select("id"),
    );
  },

  async borrarTarea(tareaId) {
    const sb = await clienteUsuario();
    tocada("borrar tarea", await sb.from("erp_tareas").delete().eq("id", tareaId).select("id"));
  },

  async citas({ empresaId, desde, hasta }) {
    const sb = await clienteUsuario();
    let q = sb.from("erp_citas").select(COL_CITA).order("inicio").limit(1000);
    if (empresaId) q = q.eq("empresa_id", empresaId);
    if (desde) q = q.gte("inicio", desde);
    if (hasta) q = q.lt("inicio", hasta);
    return ok("leer citas", await q).map((c) => aCita(c as R));
  },

  async crearCita(c) {
    const sb = await clienteUsuario();
    ok(
      "crear cita",
      await sb.from("erp_citas").insert({
        empresa_id: c.empresaId,
        titulo: c.titulo,
        inicio: c.inicio,
        duracion_min: c.duracionMin,
        lugar: c.lugar,
        notas: c.notas,
      }),
    );
  },

  async cerrarCita(citaId, estado, resultado) {
    const sb = await clienteUsuario();
    tocada("cerrar cita", await sb.from("erp_citas").update({ estado, resultado }).eq("id", citaId).select("id"));
  },

  async borrarCita(citaId) {
    const sb = await clienteUsuario();
    tocada("borrar cita", await sb.from("erp_citas").delete().eq("id", citaId).select("id"));
  },
};

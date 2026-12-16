import "server-only";
import { randomUUID } from "node:crypto";
import { clienteUsuario } from "@/lib/supabase/clientes";
import type {
  AlmacenHerramientas,
  EstadoHerramienta,
  Herramienta,
  HerramientaResumen,
  ResultadoGuardar,
  VersionActual,
  VersionHerramienta,
} from "../herramientas";
import type { Persona } from "../tipos";

function fallar(contexto: string, error: { message: string } | null): never {
  throw new Error(`${contexto}: ${error?.message ?? "error desconocido"}`);
}

// ---------------------------------------------------------------------------
// Supabase (políticas: solo el equipo)
// ---------------------------------------------------------------------------

interface Fila {
  id: string;
  nombre: string;
  descripcion: string | null;
  version: number;
  estado_actualizado_at: string | null;
  estado_actualizado_por: string | null;
  html_actualizado_at: string;
  html_actualizado_por: string | null;
}

const COLUMNAS = "id, nombre, descripcion, version, estado_actualizado_at, estado_actualizado_por, html_actualizado_at, html_actualizado_por";

async function nombresEquipo(): Promise<Map<string, string>> {
  const sb = await clienteUsuario();
  const { data } = await sb.from("equipo").select("user_id, nombre");
  return new Map((data ?? []).map((x) => [x.user_id as string, x.nombre as string]));
}

const persona = (id: string | null, nombres: Map<string, string>): Persona | null =>
  id ? { id, nombre: nombres.get(id) ?? "—" } : null;

function resumen(f: Fila, nombres: Map<string, string>): HerramientaResumen {
  return {
    id: f.id,
    nombre: f.nombre,
    descripcion: f.descripcion,
    version: f.version,
    estadoActualizadoAt: f.estado_actualizado_at,
    estadoActualizadoPor: persona(f.estado_actualizado_por, nombres),
    htmlActualizadoAt: f.html_actualizado_at,
    htmlActualizadoPor: persona(f.html_actualizado_por, nombres),
  };
}

async function versionActualSupabase(id: string): Promise<VersionActual | null> {
  const sb = await clienteUsuario();
  const { data, error } = await sb.from("erp_herramientas").select("version, estado_actualizado_at, estado_actualizado_por").eq("id", id).maybeSingle();
  if (error) fallar("Versión de la herramienta", error);
  if (!data) return null;
  const nombres = await nombresEquipo();
  return {
    version: data.version as number,
    at: data.estado_actualizado_at as string | null,
    por: data.estado_actualizado_por ? (nombres.get(data.estado_actualizado_por as string) ?? null) : null,
  };
}

export const almacenHerramientasSupabase: AlmacenHerramientas = {
  async lista() {
    const sb = await clienteUsuario();
    const [{ data, error }, nombres] = await Promise.all([sb.from("erp_herramientas").select(COLUMNAS).order("nombre"), nombresEquipo()]);
    if (error) fallar("Herramientas", error);
    return ((data ?? []) as Fila[]).map((f) => resumen(f, nombres));
  },

  async obtener(id) {
    const sb = await clienteUsuario();
    const [{ data, error }, nombres] = await Promise.all([
      sb.from("erp_herramientas").select(`${COLUMNAS}, html, estado`).eq("id", id).maybeSingle(),
      nombresEquipo(),
    ]);
    if (error) fallar("Herramienta", error);
    if (!data) return null;
    const f = data as Fila & { html: string; estado: EstadoHerramienta };
    return { ...resumen(f, nombres), html: f.html, estado: f.estado ?? {} };
  },

  async crear(d) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("erp_herramientas").insert(d).select("id").single();
    if (error) fallar("Crear herramienta", error);
    return data.id as string;
  },

  async reemplazarHtml(id, html) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("erp_herramientas").update({ html }).eq("id", id).select("id");
    if (error) fallar("Reemplazar HTML", error);
    if (!data?.length) throw new Error("Reemplazar HTML: no encontrada o sin permiso");
  },

  async guardarEstado(id, version, estado): Promise<ResultadoGuardar> {
    const sb = await clienteUsuario();
    const { data, error } = await sb
      .from("erp_herramientas")
      .update({ estado })
      .eq("id", id)
      .eq("version", version)
      .select("version, estado_actualizado_at");
    if (error) return { ok: false, conflicto: false, mensaje: error.message };
    const fila = data?.[0];
    if (fila) return { ok: true, version: fila.version as number, at: (fila.estado_actualizado_at as string | null) ?? new Date().toISOString() };
    const actual = await versionActualSupabase(id);
    if (!actual) return { ok: false, conflicto: false, mensaje: "La herramienta no existe o no tienes acceso." };
    // La fila existe pero la versión ya no es la que tenía este navegador: otra persona guardó antes.
    return { ok: false, conflicto: true, actual };
  },

  versionActual: versionActualSupabase,

  async estadoActual(id) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("erp_herramientas").select("estado, version").eq("id", id).maybeSingle();
    if (error) fallar("Estado de la herramienta", error);
    if (!data) return null;
    return { estado: (data.estado as EstadoHerramienta | null) ?? {}, version: data.version as number };
  },

  async versiones(id) {
    const sb = await clienteUsuario();
    const [{ data, error }, nombres] = await Promise.all([
      sb
        .from("erp_herramientas_versiones")
        .select("version, guardado_at, guardado_por")
        .eq("herramienta_id", id)
        .order("version", { ascending: false })
        .limit(300),
      nombresEquipo(),
    ]);
    if (error) fallar("Historial", error);
    return (data ?? []).map((v) => ({
      version: v.version as number,
      guardadoAt: v.guardado_at as string,
      guardadoPor: persona(v.guardado_por as string | null, nombres),
    }));
  },

  async estadoDeVersion(id, version) {
    const sb = await clienteUsuario();
    const { data, error } = await sb
      .from("erp_herramientas_versiones")
      .select("estado")
      .eq("herramienta_id", id)
      .eq("version", version)
      .maybeSingle();
    if (error) fallar("Versión del historial", error);
    return (data?.estado as EstadoHerramienta | undefined) ?? null;
  },

  async eliminar(id) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("erp_herramientas").delete().eq("id", id).select("id");
    if (error) fallar("Eliminar herramienta", error);
    if (!data?.length) throw new Error("Eliminar herramienta: no encontrada o sin permiso");
  },
};

// ---------------------------------------------------------------------------
// Modo demostración: en memoria, se pierde al reiniciar
// ---------------------------------------------------------------------------

interface HerramientaDemo {
  id: string;
  nombre: string;
  descripcion: string | null;
  html: string;
  htmlActualizadoAt: string;
  estado: EstadoHerramienta;
  version: number;
  estadoActualizadoAt: string | null;
  historial: { version: number; estado: EstadoHerramienta; at: string }[];
}

const g = globalThis as unknown as { __arqHerramientas?: HerramientaDemo[] };
const demo = (g.__arqHerramientas ??= []);
const YO: Persona = { id: "demo", nombre: "Modo demostración" };

const resumenDemo = (h: HerramientaDemo): HerramientaResumen => ({
  id: h.id,
  nombre: h.nombre,
  descripcion: h.descripcion,
  version: h.version,
  estadoActualizadoAt: h.estadoActualizadoAt,
  estadoActualizadoPor: h.estadoActualizadoAt ? YO : null,
  htmlActualizadoAt: h.htmlActualizadoAt,
  htmlActualizadoPor: YO,
});

const buscar = (id: string) => demo.find((h) => h.id === id);

export const almacenHerramientasMemoria: AlmacenHerramientas = {
  async lista() {
    return [...demo].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map(resumenDemo);
  },
  async obtener(id) {
    const h = buscar(id);
    return h ? ({ ...resumenDemo(h), html: h.html, estado: { ...h.estado } } satisfies Herramienta) : null;
  },
  async crear(d) {
    const id = randomUUID();
    demo.push({ id, ...d, htmlActualizadoAt: new Date().toISOString(), estado: {}, version: 0, estadoActualizadoAt: null, historial: [] });
    return id;
  },
  async reemplazarHtml(id, html) {
    const h = buscar(id);
    if (!h) throw new Error("Reemplazar HTML: no encontrada");
    h.html = html;
    h.htmlActualizadoAt = new Date().toISOString();
  },
  async guardarEstado(id, version, estado) {
    const h = buscar(id);
    if (!h) return { ok: false, conflicto: false, mensaje: "La herramienta no existe." };
    if (h.version !== version) return { ok: false, conflicto: true, actual: { version: h.version, at: h.estadoActualizadoAt, por: YO.nombre } };
    if (JSON.stringify(h.estado) === JSON.stringify(estado)) return { ok: true, version: h.version, at: h.estadoActualizadoAt ?? new Date().toISOString() };
    h.estado = { ...estado };
    h.version += 1;
    h.estadoActualizadoAt = new Date().toISOString();
    h.historial.push({ version: h.version, estado: { ...estado }, at: h.estadoActualizadoAt });
    if (h.historial.length > 300) h.historial.shift();
    return { ok: true, version: h.version, at: h.estadoActualizadoAt };
  },
  async versionActual(id) {
    const h = buscar(id);
    return h ? { version: h.version, at: h.estadoActualizadoAt, por: h.estadoActualizadoAt ? YO.nombre : null } : null;
  },
  async estadoActual(id) {
    const h = buscar(id);
    return h ? { estado: { ...h.estado }, version: h.version } : null;
  },
  async versiones(id): Promise<VersionHerramienta[]> {
    return [...(buscar(id)?.historial ?? [])].reverse().map((v) => ({ version: v.version, guardadoAt: v.at, guardadoPor: YO }));
  },
  async estadoDeVersion(id, version) {
    return buscar(id)?.historial.find((v) => v.version === version)?.estado ?? null;
  },
  async eliminar(id) {
    const i = demo.findIndex((h) => h.id === id);
    if (i >= 0) demo.splice(i, 1);
  },
};

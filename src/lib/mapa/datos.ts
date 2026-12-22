import "server-only";
import { randomUUID } from "node:crypto";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { demoDb } from "@/lib/datos/memoria";
import { CONSENTIMIENTO_MAPA } from "./consentimiento";
import { CUESTIONARIO_EJEMPLO } from "./ejemplo";
import { cuestionarioSchema, type Cuestionario, type Respuestas } from "./motor";

export interface MapaResumen {
  id: string;
  nombre: string;
  createdAt: string;
  updatedAt: string;
}

export interface Mapa extends MapaResumen {
  empresaId: string;
  empresa: string;
  version: number;
  respuestas: Respuestas;
  cuestionario: Cuestionario;
}

export interface CuestionarioGuardado {
  version: number;
  createdAt: string;
  contenido: Cuestionario;
}

/** Corre con la sesión de quien navega: las políticas de acceso de la base aplican. */
export interface AlmacenMapas {
  cuestionarioVigente(): Promise<CuestionarioGuardado | null>;
  publicarCuestionario(c: Cuestionario): Promise<void>;
  listar(empresaId: string): Promise<{ empresa: string; mapas: MapaResumen[] } | null>;
  crear(empresaId: string, nombre: string): Promise<string>;
  obtener(empresaId: string, id: string): Promise<Mapa | null>;
  /** Guarda solo si nadie guardó desde `version`; devuelve la versión nueva, o null si hubo conflicto. */
  guardar(id: string, version: number, r: Respuestas): Promise<number | null>;
  eliminar(id: string): Promise<void>;
}

function fallar(contexto: string, error: { message: string } | null): never {
  throw new Error(`${contexto}: ${error?.message ?? "error desconocido"}`);
}

const SIN_CUESTIONARIO = "El cuestionario del mapa todavía no está cargado.";

const supabase: AlmacenMapas = {
  async cuestionarioVigente() {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("dep_cuestionarios").select("version, created_at, contenido").order("version", { ascending: false }).limit(1).maybeSingle();
    if (error) fallar("leer cuestionario", error);
    return data ? { version: data.version, createdAt: data.created_at, contenido: cuestionarioSchema.parse(data.contenido) } : null;
  },
  async publicarCuestionario(c) {
    const sb = await clienteUsuario();
    const { error } = await sb.from("dep_cuestionarios").insert({ contenido: c });
    if (error) fallar("publicar cuestionario", error);
  },
  async listar(empresaId) {
    const sb = await clienteUsuario();
    const [emp, mapas] = await Promise.all([
      sb.from("empresas").select("nombre").eq("id", empresaId).maybeSingle(),
      sb.from("dep_mapas").select("id, nombre, created_at, updated_at").eq("empresa_id", empresaId).order("created_at", { ascending: false }),
    ]);
    if (emp.error || mapas.error) fallar("leer mapas", emp.error ?? mapas.error);
    if (!emp.data) return null;
    return {
      empresa: emp.data.nombre,
      mapas: (mapas.data ?? []).map((m) => ({ id: m.id, nombre: m.nombre, createdAt: m.created_at, updatedAt: m.updated_at })),
    };
  },
  async crear(empresaId, nombre) {
    const vigente = await supabase.cuestionarioVigente();
    if (!vigente) throw new Error(SIN_CUESTIONARIO);
    const sb = await clienteUsuario();
    const { data, error } = await sb
      .from("dep_mapas")
      .insert({ empresa_id: empresaId, nombre, cuestionario: vigente.version, consentimiento_version: CONSENTIMIENTO_MAPA.version })
      .select("id")
      .single();
    if (error) fallar("crear mapa", error);
    return data.id;
  },
  async obtener(empresaId, id) {
    const sb = await clienteUsuario();
    const { data, error } = await sb
      .from("dep_mapas")
      .select("id, nombre, version, respuestas, created_at, updated_at, empresas(nombre), dep_cuestionarios(contenido)")
      .eq("id", id)
      .eq("empresa_id", empresaId)
      .maybeSingle();
    if (error) fallar("leer mapa", error);
    if (!data) return null;
    return {
      id: data.id,
      empresaId,
      empresa: (data.empresas as unknown as { nombre: string } | null)?.nombre ?? "",
      nombre: data.nombre,
      version: data.version,
      respuestas: data.respuestas as Respuestas,
      cuestionario: cuestionarioSchema.parse((data.dep_cuestionarios as unknown as { contenido: unknown }).contenido),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  },
  async guardar(id, version, respuestas) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("dep_mapas").update({ respuestas }).eq("id", id).eq("version", version).select("version");
    if (error) fallar("guardar mapa", error);
    return (data?.[0]?.version as number | undefined) ?? null;
  },
  async eliminar(id) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("dep_mapas").delete().eq("id", id).select("id");
    if (error) fallar("eliminar mapa", error);
    if (!data?.length) throw new Error("No se encontró el mapa o no tienes permiso para eliminarlo.");
  },
};

// ---------------------------------------------------------------------------
// Modo demostración: en memoria, con el cuestionario ficticio
// ---------------------------------------------------------------------------
const g = globalThis as unknown as { __arqMapas?: { cuestionarios: CuestionarioGuardado[]; mapas: Omit<Mapa, "empresa">[] } };
const demo = (g.__arqMapas ??= {
  cuestionarios: [{ version: 1, createdAt: new Date().toISOString(), contenido: CUESTIONARIO_EJEMPLO }],
  mapas: [],
});
const nombreEmpresa = (id: string) => demoDb().empresas.find((e) => e.id === id)?.nombre;

const memoria: AlmacenMapas = {
  async cuestionarioVigente() {
    return demo.cuestionarios.at(-1) ?? null;
  },
  async publicarCuestionario(contenido) {
    demo.cuestionarios.push({ version: demo.cuestionarios.length + 1, createdAt: new Date().toISOString(), contenido });
  },
  async listar(empresaId) {
    const empresa = nombreEmpresa(empresaId);
    return empresa === undefined ? null : { empresa, mapas: demo.mapas.filter((m) => m.empresaId === empresaId).reverse() };
  },
  async crear(empresaId, nombre) {
    const ahora = new Date().toISOString();
    const id = randomUUID();
    demo.mapas.push({ id, empresaId, nombre, version: 0, respuestas: {}, cuestionario: demo.cuestionarios.at(-1)!.contenido, createdAt: ahora, updatedAt: ahora });
    return id;
  },
  async obtener(empresaId, id) {
    const m = demo.mapas.find((x) => x.id === id && x.empresaId === empresaId);
    return m ? { ...m, empresa: nombreEmpresa(empresaId) ?? "" } : null;
  },
  async guardar(id, version, respuestas) {
    const m = demo.mapas.find((x) => x.id === id);
    if (!m || m.version !== version) return null;
    Object.assign(m, { respuestas, version: version + 1, updatedAt: new Date().toISOString() });
    return m.version;
  },
  async eliminar(id) {
    demo.mapas = demo.mapas.filter((m) => m.id !== id);
  },
};

export function almacenMapas(): AlmacenMapas {
  exigirConfiguracion();
  return modoDemo ? memoria : supabase;
}

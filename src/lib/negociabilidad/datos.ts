import "server-only";
import { randomUUID } from "node:crypto";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { demoDb } from "@/lib/datos/memoria";
import { CONSENTIMIENTO_NEGOCIABILIDAD } from "./consentimiento";
import { MODELO_EJEMPLO } from "./ejemplo";
import { modeloSchema, respuestasSchema, type Modelo, type Respuestas, type Ruta } from "./motor";

export interface DiagnosticoResumen {
  id: string;
  nombre: string;
  ruta: Ruta;
  updatedAt: string;
}

export interface Diagnostico extends DiagnosticoResumen {
  empresaId: string;
  empresa: string;
  /** Sube con cada cambio de respuestas. */
  version: number;
  respuestas: Respuestas;
  modelo: Modelo;
}

export interface ModeloGuardado {
  version: number;
  createdAt: string;
  contenido: Modelo;
}

/** Corre con la sesión de quien navega: las políticas de acceso de la base aplican. */
export interface AlmacenNegociabilidad {
  modeloVigente(): Promise<ModeloGuardado | null>;
  publicarModelo(m: Modelo): Promise<void>;
  /** Del más nuevo al más antiguo. */
  listar(empresaId: string): Promise<{ empresa: string; diagnosticos: DiagnosticoResumen[] } | null>;
  crear(empresaId: string, nombre: string, ruta: Ruta): Promise<string>;
  obtener(empresaId: string, id: string): Promise<Diagnostico | null>;
  /** Guarda solo si nadie guardó desde `version`; devuelve la versión nueva, o null si hubo conflicto. */
  guardar(empresaId: string, id: string, version: number, r: Respuestas): Promise<number | null>;
  /** false si no existe o no hay permiso. */
  eliminar(empresaId: string, id: string): Promise<boolean>;
}

function fallar(contexto: string, error: { message: string } | null): never {
  throw new Error(`${contexto}: ${error?.message ?? "error desconocido"}`);
}

const supabase: AlmacenNegociabilidad = {
  async modeloVigente() {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("neg_modelos").select("version, created_at, contenido").order("version", { ascending: false }).limit(1).maybeSingle();
    if (error) fallar("leer modelo", error);
    return data ? { version: data.version, createdAt: data.created_at, contenido: modeloSchema.parse(data.contenido) } : null;
  },
  async publicarModelo(contenido) {
    const sb = await clienteUsuario();
    const { error } = await sb.from("neg_modelos").insert({ contenido });
    if (error) fallar("publicar modelo", error);
  },
  async listar(empresaId) {
    const sb = await clienteUsuario();
    const [emp, lista] = await Promise.all([
      sb.from("empresas").select("nombre").eq("id", empresaId).maybeSingle(),
      sb.from("neg_diagnosticos").select("id, nombre, ruta, updated_at").eq("empresa_id", empresaId).order("created_at", { ascending: false }),
    ]);
    if (emp.error || lista.error) fallar("leer diagnósticos", emp.error ?? lista.error);
    if (!emp.data) return null;
    return { empresa: emp.data.nombre, diagnosticos: (lista.data ?? []).map((d) => ({ id: d.id, nombre: d.nombre, ruta: d.ruta as Ruta, updatedAt: d.updated_at })) };
  },
  async crear(empresaId, nombre, ruta) {
    const vigente = await supabase.modeloVigente();
    if (!vigente) throw new Error("no hay modelo publicado");
    const sb = await clienteUsuario();
    const { data, error } = await sb
      .from("neg_diagnosticos")
      .insert({ empresa_id: empresaId, nombre, ruta, modelo: vigente.version, consentimiento_version: CONSENTIMIENTO_NEGOCIABILIDAD.version })
      .select("id")
      .single();
    if (error) fallar("crear diagnóstico", error);
    return data.id;
  },
  async obtener(empresaId, id) {
    const sb = await clienteUsuario();
    const { data, error } = await sb
      .from("neg_diagnosticos")
      .select("id, nombre, ruta, version, respuestas, updated_at, empresas(nombre), neg_modelos(contenido)")
      .eq("id", id)
      .eq("empresa_id", empresaId)
      .maybeSingle();
    if (error) fallar("leer diagnóstico", error);
    if (!data) return null;
    return {
      id: data.id,
      empresaId,
      empresa: (data.empresas as unknown as { nombre: string } | null)?.nombre ?? "",
      nombre: data.nombre,
      ruta: data.ruta as Ruta,
      version: data.version,
      respuestas: respuestasSchema.parse(data.respuestas),
      modelo: modeloSchema.parse((data.neg_modelos as unknown as { contenido: unknown }).contenido),
      updatedAt: data.updated_at,
    };
  },
  async guardar(empresaId, id, version, respuestas) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("neg_diagnosticos").update({ respuestas }).eq("id", id).eq("empresa_id", empresaId).eq("version", version).select("version");
    if (error) fallar("guardar diagnóstico", error);
    return (data?.[0]?.version as number | undefined) ?? null;
  },
  async eliminar(empresaId, id) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("neg_diagnosticos").delete().eq("id", id).eq("empresa_id", empresaId).select("id");
    if (error) fallar("eliminar diagnóstico", error);
    return Boolean(data?.length);
  },
};

// ---------------------------------------------------------------------------
// Modo demostración: en memoria, con el modelo ficticio
// ---------------------------------------------------------------------------
type DiagnosticoDemo = Omit<Diagnostico, "empresa">;
const g = globalThis as unknown as { __arqNegociabilidad?: { modelos: ModeloGuardado[]; diagnosticos: DiagnosticoDemo[] } };
const demo = (g.__arqNegociabilidad ??= { modelos: [{ version: 1, createdAt: new Date().toISOString(), contenido: MODELO_EJEMPLO }], diagnosticos: [] });
const nombreEmpresa = (id: string) => demoDb().empresas.find((e) => e.id === id)?.nombre;
const buscar = (empresaId: string, id: string) => demo.diagnosticos.find((d) => d.id === id && d.empresaId === empresaId);

const memoria: AlmacenNegociabilidad = {
  async modeloVigente() {
    return demo.modelos.at(-1) ?? null;
  },
  async publicarModelo(contenido) {
    demo.modelos.push({ version: demo.modelos.length + 1, createdAt: new Date().toISOString(), contenido });
  },
  async listar(empresaId) {
    const empresa = nombreEmpresa(empresaId);
    return empresa === undefined ? null : { empresa, diagnosticos: demo.diagnosticos.filter((d) => d.empresaId === empresaId).reverse() };
  },
  async crear(empresaId, nombre, ruta) {
    const id = randomUUID();
    demo.diagnosticos.push({
      id,
      empresaId,
      nombre,
      ruta,
      version: 0,
      respuestas: { verificaciones: {}, preguntas: {} },
      modelo: demo.modelos.at(-1)!.contenido,
      updatedAt: new Date().toISOString(),
    });
    return id;
  },
  async obtener(empresaId, id) {
    const d = buscar(empresaId, id);
    return d ? { ...d, empresa: nombreEmpresa(empresaId) ?? "" } : null;
  },
  async guardar(empresaId, id, version, respuestas) {
    const d = buscar(empresaId, id);
    if (!d || d.version !== version) return null;
    Object.assign(d, { respuestas, version: version + 1, updatedAt: new Date().toISOString() });
    return d.version;
  },
  async eliminar(empresaId, id) {
    if (!buscar(empresaId, id)) return false;
    demo.diagnosticos = demo.diagnosticos.filter((d) => d.id !== id);
    return true;
  },
};

export function almacenNegociabilidad(): AlmacenNegociabilidad {
  exigirConfiguracion();
  return modoDemo ? memoria : supabase;
}

import "server-only";
import { randomUUID } from "node:crypto";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { demoDb } from "@/lib/datos/memoria";
import { CONSENTIMIENTO_SOLVENCIA } from "./consentimiento";
import { MODELO_EJEMPLO } from "./ejemplo";
import { cifrasSchema, modeloSchema, type Cifras, type Modelo, type Moneda } from "./motor";

export interface DatosEvaluacion {
  /** Fecha del balance, AAAA-MM-DD. */
  corte: string;
  moneda: Moneda;
  cifras: Cifras;
}

export interface Evaluacion extends DatosEvaluacion {
  id: string;
  empresaId: string;
  empresa: string;
  /** Versión del modelo con que se calcula. */
  version: number;
  modelo: Modelo;
}

export interface ModeloGuardado {
  version: number;
  createdAt: string;
  contenido: Modelo;
}

/** Corre con la sesión de quien navega: las políticas de acceso de la base aplican. */
export interface AlmacenSolvencia {
  modeloVigente(): Promise<ModeloGuardado | null>;
  publicarModelo(m: Modelo): Promise<void>;
  /** Del balance más nuevo al más antiguo. */
  listar(empresaId: string): Promise<{ empresa: string; evaluaciones: Evaluacion[] } | null>;
  obtener(empresaId: string, id: string): Promise<Evaluacion | null>;
  crear(empresaId: string, d: DatosEvaluacion): Promise<string>;
  /** Corrige las cifras; la evaluación sigue con el modelo con que nació. */
  corregir(empresaId: string, id: string, d: DatosEvaluacion): Promise<void>;
  eliminar(empresaId: string, id: string): Promise<void>;
}

/** Error con un mensaje pensado para quien usa la pantalla. */
export class ErrorSolvencia extends Error {}
const repetida = () => new ErrorSolvencia("Ya hay un balance guardado con esa fecha. Ábrelo para corregirlo.");
const noEncontrada = () => new ErrorSolvencia("No se encontró el balance o no tienes permiso para cambiarlo.");
const sinModelo = () => new ErrorSolvencia("El modelo del índice todavía no está cargado.");

function fallar(contexto: string, error: { message: string; code?: string } | null): never {
  if (error?.code === "23505") throw repetida();
  throw new Error(`${contexto}: ${error?.message ?? "error desconocido"}`);
}

const COLUMNAS = "id, corte, modelo, moneda, cifras, sol_modelos(contenido)";
type Fila = { id: string; corte: string; modelo: number; moneda: string; cifras: unknown; sol_modelos: unknown };
const aEvaluacion = (f: Fila, empresaId: string, empresa: string): Evaluacion => ({
  id: f.id,
  empresaId,
  empresa,
  corte: f.corte,
  moneda: f.moneda as Moneda,
  cifras: cifrasSchema.parse(f.cifras),
  version: f.modelo,
  modelo: modeloSchema.parse((f.sol_modelos as { contenido: unknown }).contenido),
});

const supabase: AlmacenSolvencia = {
  async modeloVigente() {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("sol_modelos").select("version, created_at, contenido").order("version", { ascending: false }).limit(1).maybeSingle();
    if (error) fallar("leer modelo", error);
    return data ? { version: data.version, createdAt: data.created_at, contenido: modeloSchema.parse(data.contenido) } : null;
  },
  async publicarModelo(contenido) {
    const sb = await clienteUsuario();
    const { error } = await sb.from("sol_modelos").insert({ contenido });
    if (error) fallar("publicar modelo", error);
  },
  async listar(empresaId) {
    const sb = await clienteUsuario();
    const [emp, evs] = await Promise.all([
      sb.from("empresas").select("nombre").eq("id", empresaId).maybeSingle(),
      sb.from("sol_evaluaciones").select(COLUMNAS).eq("empresa_id", empresaId).order("corte", { ascending: false }),
    ]);
    if (emp.error || evs.error) fallar("leer balances", emp.error ?? evs.error);
    if (!emp.data) return null;
    const empresa = emp.data.nombre as string;
    return { empresa, evaluaciones: (evs.data as Fila[]).map((f) => aEvaluacion(f, empresaId, empresa)) };
  },
  async obtener(empresaId, id) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("sol_evaluaciones").select(`${COLUMNAS}, empresas(nombre)`).eq("id", id).eq("empresa_id", empresaId).maybeSingle();
    if (error) fallar("leer balance", error);
    return data ? aEvaluacion(data as Fila, empresaId, (data.empresas as unknown as { nombre: string } | null)?.nombre ?? "") : null;
  },
  async crear(empresaId, d) {
    const vigente = await supabase.modeloVigente();
    if (!vigente) throw sinModelo();
    const sb = await clienteUsuario();
    const { data, error } = await sb
      .from("sol_evaluaciones")
      .insert({ empresa_id: empresaId, ...d, modelo: vigente.version, consentimiento_version: CONSENTIMIENTO_SOLVENCIA.version })
      .select("id")
      .single();
    if (error) fallar("guardar balance", error);
    return data.id;
  },
  async corregir(empresaId, id, d) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("sol_evaluaciones").update(d).eq("id", id).eq("empresa_id", empresaId).select("id");
    if (error) fallar("corregir balance", error);
    if (!data?.length) throw noEncontrada();
  },
  async eliminar(empresaId, id) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("sol_evaluaciones").delete().eq("id", id).eq("empresa_id", empresaId).select("id");
    if (error) fallar("eliminar balance", error);
    if (!data?.length) throw noEncontrada();
  },
};

// ---------------------------------------------------------------------------
// Modo demostración: en memoria, con el modelo ficticio
// ---------------------------------------------------------------------------
type EvaluacionDemo = Omit<Evaluacion, "empresa">;
const g = globalThis as unknown as { __arqSolvencia?: { modelos: ModeloGuardado[]; evaluaciones: EvaluacionDemo[] } };
const demo = (g.__arqSolvencia ??= { modelos: [{ version: 1, createdAt: new Date().toISOString(), contenido: MODELO_EJEMPLO }], evaluaciones: [] });
const nombreEmpresa = (id: string) => demoDb().empresas.find((e) => e.id === id)?.nombre;
const buscar = (empresaId: string, id: string) => demo.evaluaciones.find((e) => e.id === id && e.empresaId === empresaId);
const chocan = (empresaId: string, corte: string, id?: string) => demo.evaluaciones.some((e) => e.empresaId === empresaId && e.corte === corte && e.id !== id);

const memoria: AlmacenSolvencia = {
  async modeloVigente() {
    return demo.modelos.at(-1) ?? null;
  },
  async publicarModelo(contenido) {
    demo.modelos.push({ version: demo.modelos.length + 1, createdAt: new Date().toISOString(), contenido });
  },
  async listar(empresaId) {
    const empresa = nombreEmpresa(empresaId);
    if (empresa === undefined) return null;
    const evaluaciones = demo.evaluaciones.filter((e) => e.empresaId === empresaId).sort((a, b) => b.corte.localeCompare(a.corte));
    return { empresa, evaluaciones: evaluaciones.map((e) => ({ ...e, empresa })) };
  },
  async obtener(empresaId, id) {
    const e = buscar(empresaId, id);
    return e ? { ...e, empresa: nombreEmpresa(empresaId) ?? "" } : null;
  },
  async crear(empresaId, d) {
    if (chocan(empresaId, d.corte)) throw repetida();
    const { version, contenido: modelo } = demo.modelos.at(-1)!;
    const id = randomUUID();
    demo.evaluaciones.push({ id, empresaId, ...d, version, modelo });
    return id;
  },
  async corregir(empresaId, id, d) {
    const e = buscar(empresaId, id);
    if (!e) throw noEncontrada();
    if (chocan(empresaId, d.corte, id)) throw repetida();
    Object.assign(e, d);
  },
  async eliminar(empresaId, id) {
    if (!buscar(empresaId, id)) throw noEncontrada();
    demo.evaluaciones = demo.evaluaciones.filter((e) => e.id !== id);
  },
};

export function almacenSolvencia(): AlmacenSolvencia {
  exigirConfiguracion();
  return modoDemo ? memoria : supabase;
}

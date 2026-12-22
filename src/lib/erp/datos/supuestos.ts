import "server-only";
import { randomUUID } from "node:crypto";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { datosSupuestoSchema, type NuevoSupuesto, type Supuesto } from "../supuestos";

/** Solo administradores. */
export interface AlmacenSupuestos {
  listar(): Promise<Supuesto[]>;
  obtener(id: string): Promise<Supuesto | null>;
  crear(s: NuevoSupuesto): Promise<string>;
  guardar(id: string, s: NuevoSupuesto): Promise<void>;
  borrar(id: string): Promise<void>;
}

const COLUMNAS = "id, encargo_id, proyecto, nombre, datos";
const aSupuesto = (f: Record<string, unknown>): Supuesto => ({
  id: f.id as string,
  encargoId: (f.encargo_id as string) ?? null,
  proyecto: (f.proyecto as string) ?? null,
  nombre: f.nombre as string,
  datos: datosSupuestoSchema.parse(f.datos),
});
const aFila = (s: NuevoSupuesto) => ({ encargo_id: s.encargoId, proyecto: s.proyecto, nombre: s.nombre, datos: s.datos });

export const almacenSupuestosSupabase: AlmacenSupuestos = {
  async listar() {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("erp_supuestos").select(COLUMNAS).order("created_at");
    if (error) throw new Error(`leer supuestos: ${error.message}`);
    return data.map(aSupuesto);
  },
  async obtener(id) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("erp_supuestos").select(COLUMNAS).eq("id", id).maybeSingle();
    if (error) throw new Error(`leer el supuesto: ${error.message}`);
    return data && aSupuesto(data);
  },
  async crear(s) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("erp_supuestos").insert(aFila(s)).select("id").single();
    if (error) throw new Error(`crear el supuesto: ${error.message}`);
    return data.id as string;
  },
  async guardar(id, s) {
    const sb = await clienteUsuario();
    const { data, error } = await sb.from("erp_supuestos").update(aFila(s)).eq("id", id).select("id");
    if (error) throw new Error(`guardar el supuesto: ${error.message}`);
    if (!data.length) throw new Error("El supuesto ya no existe.");
  },
  async borrar(id) {
    const sb = await clienteUsuario();
    const { error } = await sb.from("erp_supuestos").delete().eq("id", id);
    if (error) throw new Error(`borrar el supuesto: ${error.message}`);
  },
};

const g = globalThis as unknown as { __arqSupuestos?: Map<string, Supuesto> };
const memoria = (g.__arqSupuestos ??= new Map());

/** Modo demostración. */
export const almacenSupuestosMemoria: AlmacenSupuestos = {
  async listar() {
    return structuredClone([...memoria.values()]);
  },
  async obtener(id) {
    return structuredClone(memoria.get(id) ?? null);
  },
  async crear(s) {
    const id = randomUUID();
    memoria.set(id, { ...s, id });
    return id;
  },
  async guardar(id, s) {
    if (!memoria.has(id)) throw new Error("El supuesto ya no existe.");
    memoria.set(id, { ...s, id });
  },
  async borrar(id) {
    memoria.delete(id);
  },
};

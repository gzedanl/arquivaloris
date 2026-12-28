import "server-only";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { demoDb } from "@/lib/datos/memoria";
import { entorno, exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { almacenErpMemoria } from "@/lib/erp/datos/memoria";
import { hoyChile } from "@/lib/erp/pipeline";
import { almacenMapas } from "@/lib/mapa/datos";
import { cuestionarioSchema, type Cuestionario, type Respuestas } from "@/lib/mapa/motor";
import { almacenServiciosMemoria } from "@/lib/servicios/memoria";
import { almacenSolvencia, type DatosEvaluacion } from "@/lib/solvencia/datos";
import { modeloSchema, type Modelo } from "@/lib/solvencia/motor";
import { clienteServicio } from "@/lib/supabase/clientes";
import { CONSENTIMIENTO_CUENTA, HERRAMIENTAS, type DatosCuenta } from "./cuenta";

/**
 * ¿Están abiertas al público las aplicaciones gratuitas? Se abren a propósito (HERRAMIENTAS_ABIERTAS=si) y solo con
 * Resend configurado: sin él, quien cree una cuenta no recibe el enlace para confirmarla.
 */
export const herramientasAbiertas = () => modoDemo || (process.env.HERRAMIENTAS_ABIERTAS === "si" && Boolean(entorno.resendApiKey));

/**
 * 404 mientras estén cerradas. Cada página que lea preguntas la llama antes de leerlas: el aviso del layout tapa la
 * pantalla, pero la página igual se arma y sus datos viajan en el HTML.
 */
export async function exigirHerramientasAbiertas() {
  await connection();
  if (!herramientasAbiertas()) notFound();
}

/** Lo que se respondió sin cuenta, listo para guardarse al activarla. */
export type DatosHerramienta = { datos: Respuestas | DatosEvaluacion; modelo: number } | { datos: null; modelo: null };
export type RegistroNuevo = DatosCuenta & DatosHerramienta & { resumen: string; pideClave: boolean };

export interface Registro {
  correo: string;
  nombre: string;
  empresa: string;
  resumen: string;
  herramienta: DatosCuenta["herramienta"];
  pideClave: boolean;
}

export interface Activacion {
  empresaId: string;
  /** Mapa o balance creado; null si no había nada que guardar. */
  itemId: string | null;
  nueva: boolean;
}

/** Corre con privilegios de servicio: quien llama debe haber validado todo antes. */
interface AlmacenGratis {
  cuestionarioMapa(): Promise<{ version: number; contenido: Cuestionario } | null>;
  modeloSolvencia(): Promise<{ version: number; contenido: Modelo } | null>;
  /** Cuenta el envío y dice si está dentro del tope. */
  puedeEnviar(correo: string): Promise<boolean>;
  registrar(r: RegistroNuevo): Promise<string>;
  obtener(id: string): Promise<Registro | null>;
  /** Solo después de que `userId` confirmó su correo. */
  activar(id: string, userId: string): Promise<Activacion>;
}

function fallar(contexto: string, error: { message: string } | null): never {
  throw new Error(`${contexto}: ${error?.message ?? "sin respuesta"}`);
}

async function vigente(tabla: "dep_cuestionarios" | "sol_modelos") {
  const { data, error } = await clienteServicio().from(tabla).select("version, contenido").order("version", { ascending: false }).limit(1).maybeSingle();
  if (error) fallar(`leer ${tabla}`, error);
  return data as { version: number; contenido: unknown } | null;
}

const supabase: AlmacenGratis = {
  async cuestionarioMapa() {
    const v = await vigente("dep_cuestionarios");
    return v && { version: v.version, contenido: cuestionarioSchema.parse(v.contenido) };
  },
  async modeloSolvencia() {
    const v = await vigente("sol_modelos");
    return v && { version: v.version, contenido: modeloSchema.parse(v.contenido) };
  },
  async puedeEnviar(correo) {
    const { data, error } = await clienteServicio().rpc("srv_puede_enviar", { p_correo: correo });
    if (error) fallar("tope de correos", error);
    return data === true;
  },
  async registrar({ pideClave, ...r }) {
    const { data, error } = await clienteServicio()
      .from("srv_registros")
      .insert({ ...r, pide_clave: pideClave, consentimiento_version: CONSENTIMIENTO_CUENTA.version })
      .select("id")
      .single();
    if (error) fallar("guardar registro", error);
    return data.id as string;
  },
  async obtener(id) {
    const { data, error } = await clienteServicio().from("srv_registros").select("correo, nombre, empresa, resumen, herramienta, pide_clave").eq("id", id).maybeSingle();
    if (error) fallar("leer registro", error);
    if (!data) return null;
    const { pide_clave: pideClave, ...r } = data;
    return { ...r, pideClave } as Registro;
  },
  async activar(id, userId) {
    const { data, error } = await clienteServicio().rpc("srv_activar_registro", { p_registro: id, p_user: userId });
    const fila = (data as { empresa_id: string; item_id: string | null; nueva: boolean }[] | null)?.[0];
    if (error || !fila) fallar("activar registro", error);
    return { empresaId: fila.empresa_id, itemId: fila.item_id, nueva: fila.nueva };
  },
};

// ---------------------------------------------------------------------------
// Modo demostración: en memoria. Reproduce el caso común (correo nuevo, o contacto que ya existe).
// ---------------------------------------------------------------------------
const g = globalThis as unknown as { __arqRegistros?: Map<string, RegistroNuevo & { activacion?: Activacion }> };
const registros = (g.__arqRegistros ??= new Map());

const memoria: AlmacenGratis = {
  cuestionarioMapa: () => almacenMapas().cuestionarioVigente(),
  modeloSolvencia: () => almacenSolvencia().modeloVigente(),
  async puedeEnviar() {
    return true;
  },
  async registrar(r) {
    const id = randomUUID();
    registros.set(id, r);
    return id;
  },
  async obtener(id) {
    return registros.get(id) ?? null;
  },
  async activar(id) {
    const r = registros.get(id);
    if (!r) throw new Error("registro no encontrado");
    if (r.activacion) return r.activacion;
    const db = demoDb();
    const fecha = new Date().toISOString();
    let empresaId = db.contactos.find((c) => c.correo.toLowerCase() === r.correo)?.empresaId;
    const nueva = !empresaId;
    if (!empresaId) {
      empresaId = randomUUID();
      db.empresas.push({
        id: empresaId, nombre: r.empresa, rut: null, rubro: "", tramoVentas: "", tramoClientes: "", sistema: "",
        estado: "nuevo", calificado: false, notas: null, createdAt: fecha, origen: "herramientas",
      });
      db.contactos.push({ id: randomUUID(), empresaId, nombre: r.nombre, correo: r.correo, telefono: r.telefono, cargo: null });
    }
    const yaTiene = await almacenServiciosMemoria.listar(empresaId);
    for (const s of HERRAMIENTAS)
      if (!yaTiene.some((x) => x.servicio === s)) await almacenServiciosMemoria.guardar(empresaId, s, { estado: "activo", inicio: hoyChile(), cuotaUf: null, enlace: null });
    let itemId: string | null = null;
    if (r.herramienta === "mapa") {
      itemId = await almacenMapas().crear(empresaId, "Primer mapa");
      await almacenMapas().guardar(itemId, 0, r.datos as Respuestas);
    } else if (r.herramienta === "solvencia") {
      itemId = await almacenSolvencia().crear(empresaId, r.datos as DatosEvaluacion).catch(() => null);
    }
    db.actividad.push({ empresaId, tipo: "cuenta_gratis", detalle: { nombre: r.nombre, resumen: r.resumen }, fecha });
    await almacenErpMemoria.crearTarea({
      empresaId,
      titulo: "Llamar: creó su cuenta gratuita",
      detalle: `${r.nombre} · ${r.telefono}\n${r.resumen}`,
      tipo: "llamada",
      vence: hoyChile(),
      asignadoId: db.empresas.find((e) => e.id === empresaId)?.responsableId ?? null,
    });
    r.activacion = { empresaId, itemId, nueva };
    return r.activacion;
  },
};

export function almacenGratis(): AlmacenGratis {
  exigirConfiguracion();
  return modoDemo ? memoria : supabase;
}

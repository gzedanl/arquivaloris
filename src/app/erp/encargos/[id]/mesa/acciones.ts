"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { almacenEncargos, almacenMesa } from "@/lib/erp/datos";
import {
  CATEGORIAS_REQUERIMIENTO,
  ESTADOS_REQUERIMIENTO,
  leerPlanilla,
  PLANTILLA_LEVANTAMIENTO,
  PRIORIDADES,
  revisarEnlace,
  siguienteCodigo,
  type DatosRequerimiento,
} from "@/lib/erp/mesa";
import type { Resultado } from "../../../_componentes/FormResultado";

const uuid = z.uuid();
const no = (mensaje: string): Resultado => ({ ok: false, mensaje });
const listo = (mensaje: string): Resultado => {
  refresh();
  return { ok: true, mensaje };
};

async function comoEquipo(hacer: (yo: Awaited<ReturnType<typeof exigirEquipo>>) => Promise<Resultado>): Promise<Resultado> {
  const yo = await exigirEquipo();
  try {
    return await hacer(yo);
  } catch (e) {
    unstable_rethrow(e);
    return no(e instanceof Error ? e.message.replace(/^[^:]+: /, "") : "No se pudo guardar.");
  }
}

export async function iniciarMesa(encargoId: string): Promise<Resultado> {
  return comoEquipo(async () => {
    const id = uuid.parse(encargoId);
    if (!(await almacenEncargos().obtener(id))) return no("El encargo no existe.");
    const mesa = almacenMesa();
    if ((await mesa.etapas(id)).length) return no("La mesa ya está iniciada.");
    await mesa.iniciar(id, PLANTILLA_LEVANTAMIENTO);
    return listo("Mesa iniciada con 7 etapas.");
  });
}

const fecha = z.union([z.literal(""), z.iso.date()]).transform((s) => s || null);

export async function cambiarEtapa(etapaId: string, _prev: Resultado | null, form: FormData): Promise<Resultado> {
  return comoEquipo(async (yo) => {
    const r = z
      .object({ estado: z.enum(["pendiente", "en_curso", "cerrada"]), inicio: fecha, fin: fecha, estadoAnterior: z.enum(["pendiente", "en_curso", "cerrada"]) })
      .safeParse(Object.fromEntries(form));
    if (!r.success) return no("Revisa el estado y las fechas.");
    const { estado, estadoAnterior, inicio, fin } = r.data;
    if ((estado === "cerrada") !== (estadoAnterior === "cerrada") && yo.rol !== "admin") return no("Solo un administrador cierra o reabre una etapa.");
    if (inicio && fin && fin < inicio) return no("El fin no puede ser antes del inicio.");
    await almacenMesa().cambiarEtapa(uuid.parse(etapaId), { estado, inicio, fin });
    return listo(estado === "cerrada" && estadoAnterior !== "cerrada" ? "Etapa cerrada." : "Guardado.");
  });
}

export async function agregarCondicion(encargoId: string, etapaId: string, _prev: Resultado | null, form: FormData): Promise<Resultado> {
  return comoEquipo(async () => {
    const texto = String(form.get("texto") ?? "").trim();
    if (!texto || texto.length > 500) return no("Escribe la condición (hasta 500 caracteres).");
    await almacenMesa().agregarCondicion(uuid.parse(encargoId), uuid.parse(etapaId), texto);
    return listo("Agregada.");
  });
}

export async function marcarCondicion(condicionId: string, cumplida: boolean): Promise<Resultado> {
  return comoEquipo(async () => {
    await almacenMesa().marcarCondicion(uuid.parse(condicionId), cumplida);
    return listo(cumplida ? "Cumplida." : "Pendiente.");
  });
}

export async function borrarCondicion(condicionId: string): Promise<Resultado> {
  return comoEquipo(async () => {
    await almacenMesa().borrarCondicion(uuid.parse(condicionId));
    return listo("Borrada.");
  });
}

const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => s || null);

const requerimientoSchema = z.object({
  categoria: z.enum(CATEGORIAS_REQUERIMIENTO.map((c) => c.id) as [string, ...string[]]),
  descripcion: z.string().trim().min(1).max(1000),
  finalidad: texto(1000),
  prioridad: z.enum(PRIORIDADES),
  proveedor: texto(200),
  analistaId: z.union([z.literal(""), z.uuid(), z.literal("demo")]).transform((s) => s || null),
  solicitadoEl: fecha,
  comprometidoEl: fecha,
  estado: z.enum(ESTADOS_REQUERIMIENTO),
  enlace: texto(2000),
  observaciones: texto(4000),
  etapaId: z.union([z.literal(""), z.uuid()]).transform((s) => s || null),
});

/** Lee y valida el formulario de un requerimiento. Devuelve un mensaje si algo falta. */
function leerRequerimiento(form: FormData, porDefecto: Partial<Record<string, string>> = {}): DatosRequerimiento | string {
  const crudo = Object.fromEntries(
    ["categoria", "descripcion", "finalidad", "prioridad", "proveedor", "analistaId", "solicitadoEl", "comprometidoEl", "estado", "enlace", "observaciones", "etapaId"].map((k) => [
      k,
      String(form.get(k) ?? porDefecto[k] ?? ""),
    ]),
  );
  const r = requerimientoSchema.safeParse(crudo);
  if (!r.success) {
    const campo = String(r.error.issues[0].path[0]);
    return campo === "descripcion" ? "Falta la descripción." : `Revisa el campo ${campo === "comprometidoEl" || campo === "solicitadoEl" ? "de fechas" : campo}.`;
  }
  const d = r.data as DatosRequerimiento;
  if (d.enlace) {
    const e = revisarEnlace(d.enlace);
    if (!e.ok) return e.mensaje;
    d.enlace = e.enlace;
  }
  if (d.estado === "validado" && (!d.enlace || !d.analistaId)) return "Para validarlo, agrega el enlace al documento y quién lo analizó.";
  if (d.estado === "solicitado" && !d.solicitadoEl) d.solicitadoEl = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
  return d;
}

export async function crearRequerimiento(encargoId: string, _prev: Resultado | null, form: FormData): Promise<Resultado> {
  return comoEquipo(async () => {
    const id = uuid.parse(encargoId);
    const d = leerRequerimiento(form, { estado: "pendiente_solicitar", prioridad: "media" });
    if (typeof d === "string") return no(d);
    const mesa = almacenMesa();
    const codigo = siguienteCodigo(d.categoria, await mesa.codigos(id));
    await mesa.crearRequerimientos(id, [{ ...d, codigo }]);
    return listo(`Creado ${codigo}.`);
  });
}

export async function guardarRequerimiento(id: string, _prev: Resultado | null, form: FormData): Promise<Resultado> {
  return comoEquipo(async () => {
    const d = leerRequerimiento(form);
    if (typeof d === "string") return no(d);
    await almacenMesa().guardarRequerimiento(uuid.parse(id), d);
    return listo("Guardado.");
  });
}

export async function archivarRequerimiento(id: string, archivado: boolean): Promise<Resultado> {
  return comoEquipo(async () => {
    await almacenMesa().archivarRequerimiento(uuid.parse(id), archivado);
    return listo(archivado ? "Archivado." : "Restaurado.");
  });
}

/** Carga varios requerimientos copiados de una planilla (filas separadas por tabulación). */
export async function importarRequerimientos(encargoId: string, _prev: Resultado | null, form: FormData): Promise<Resultado> {
  return comoEquipo(async () => {
    const id = uuid.parse(encargoId);
    const { filas, errores } = leerPlanilla(String(form.get("planilla") ?? ""));
    if (errores.length) return no(errores.slice(0, 3).join(" "));
    if (!filas.length) return no("No encontré filas para cargar.");
    const mesa = almacenMesa();
    const usados = await mesa.codigos(id);
    const lista = filas.map((f) => {
      const codigo = siguienteCodigo(f.categoria, usados);
      usados.push(codigo);
      return { ...f, codigo, analistaId: null, solicitadoEl: null, estado: "pendiente_solicitar" as const, enlace: null, observaciones: null, etapaId: null };
    });
    await mesa.crearRequerimientos(id, lista);
    return listo(`Cargados ${lista.length} requerimientos.`);
  });
}

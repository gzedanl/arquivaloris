"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { almacenNegociabilidad } from "@/lib/negociabilidad/datos";
import { IDS_RUTA, validarRespuestas, type Respuestas } from "@/lib/negociabilidad/motor";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import type { Estado } from "../../../acciones";

const SIN_CONEXION = "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.";

export async function crearDiagnostico(empresaId: string, _prev: Estado | null, form: FormData): Promise<Estado> {
  const acceso = await exigirAccesoServicio(empresaId, "capital");
  if (!acceso.puedeEditar) return { ok: false, mensaje: "Tu acceso es solo de lectura." };
  const d = z.object({ nombre: z.string().trim().min(1).max(200), ruta: z.enum(IDS_RUTA) }).safeParse({ nombre: form.get("nombre"), ruta: form.get("ruta") });
  if (!d.success) return { ok: false, mensaje: "Ponle un nombre y elige qué van a negociar." };
  if (form.get("acepto") !== "on") return { ok: false, mensaje: "Para empezar hay que aceptar la autorización." };
  let id: string;
  try {
    id = await almacenNegociabilidad().crear(empresaId, d.data.nombre, d.data.ruta);
  } catch {
    return { ok: false, mensaje: SIN_CONEXION };
  }
  redirect(`/cliente/capital/${empresaId}/indice/${id}`);
}

export type Guardado = { ok: true; version: number } | { ok: false; mensaje: string; conflicto: boolean };

/** Guarda todas las respuestas. No refresca la página: el cuestionario ya las tiene en pantalla. */
export async function guardarRespuestas(empresaId: string, id: string, version: number, respuestas: Respuestas): Promise<Guardado> {
  const acceso = await exigirAccesoServicio(empresaId, "capital");
  if (!acceso.puedeEditar) return { ok: false, conflicto: false, mensaje: "Tu acceso es solo de lectura." };
  const ids = z.object({ id: z.uuid(), version: z.number().int().min(0) }).safeParse({ id, version });
  if (!ids.success) return { ok: false, conflicto: false, mensaje: "Diagnóstico no válido." };
  try {
    const d = await almacenNegociabilidad().obtener(empresaId, ids.data.id);
    const validas = d && validarRespuestas(d.modelo, respuestas);
    if (!validas) return { ok: false, conflicto: false, mensaje: "Hay respuestas no válidas." };
    const nueva = await almacenNegociabilidad().guardar(empresaId, d.id, ids.data.version, validas);
    if (nueva === null) return { ok: false, conflicto: true, mensaje: "Otra persona cambió este diagnóstico. Recarga la página para ver su versión." };
    return { ok: true, version: nueva };
  } catch {
    return { ok: false, conflicto: false, mensaje: SIN_CONEXION };
  }
}

export async function eliminarDiagnostico(empresaId: string, id: string): Promise<Estado> {
  const { rol } = await exigirAccesoServicio(empresaId, "capital");
  if (rol !== "equipo" && rol !== "dueno") return { ok: false, mensaje: "Solo el dueño puede eliminar un diagnóstico." };
  if (!z.uuid().safeParse(id).success) return { ok: false, mensaje: "Diagnóstico no válido." };
  try {
    if (!(await almacenNegociabilidad().eliminar(empresaId, id))) return { ok: false, mensaje: "No encontré el diagnóstico." };
  } catch {
    return { ok: false, mensaje: "No se pudo eliminar. Revisa tu conexión e inténtalo de nuevo." };
  }
  refresh();
  return { ok: true, mensaje: "Diagnóstico eliminado." };
}

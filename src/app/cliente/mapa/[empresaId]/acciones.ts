"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { almacenMapas } from "@/lib/mapa/datos";
import { validarRespuestas, type Respuestas } from "@/lib/mapa/motor";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import type { Estado } from "../../acciones";

export async function crearMapa(empresaId: string, _prev: Estado | null, form: FormData): Promise<Estado> {
  const acceso = await exigirAccesoServicio(empresaId, "mapa");
  if (!acceso.puedeEditar) return { ok: false, mensaje: "Tu acceso es solo de lectura." };
  const nombre = z.string().trim().min(1).max(200).safeParse(form.get("nombre"));
  if (!nombre.success) return { ok: false, mensaje: "Ponle un nombre al mapa." };
  if (form.get("acepto") !== "on") return { ok: false, mensaje: "Para empezar hay que aceptar la autorización." };
  let id: string;
  try {
    id = await almacenMapas().crear(empresaId, nombre.data);
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo crear el mapa." };
  }
  redirect(`/cliente/mapa/${empresaId}/${id}`);
}

export type Guardado = { ok: true; version: number } | { ok: false; mensaje: string; conflicto: boolean };

/** Guarda todas las respuestas del mapa. No refresca la página: el cuestionario ya las tiene en pantalla. */
export async function guardarRespuestas(empresaId: string, mapaId: string, version: number, respuestas: Respuestas): Promise<Guardado> {
  const acceso = await exigirAccesoServicio(empresaId, "mapa");
  if (!acceso.puedeEditar) return { ok: false, conflicto: false, mensaje: "Tu acceso es solo de lectura." };
  const ids = z.object({ m: z.uuid(), v: z.number().int().min(0) }).safeParse({ m: mapaId, v: version });
  if (!ids.success) return { ok: false, conflicto: false, mensaje: "Mapa no válido." };
  try {
    const mapa = await almacenMapas().obtener(empresaId, ids.data.m);
    const validas = mapa && validarRespuestas(mapa.cuestionario, respuestas);
    if (!validas) return { ok: false, conflicto: false, mensaje: "Hay respuestas incompletas o no válidas." };
    const nueva = await almacenMapas().guardar(ids.data.m, ids.data.v, validas);
    if (nueva === null) return { ok: false, conflicto: true, mensaje: "Otra persona cambió este mapa. Recarga la página para ver su versión." };
    return { ok: true, version: nueva };
  } catch {
    return { ok: false, conflicto: false, mensaje: "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo." };
  }
}

export async function eliminarMapa(empresaId: string, mapaId: string): Promise<Estado> {
  const { rol } = await exigirAccesoServicio(empresaId, "mapa");
  if (rol !== "equipo" && rol !== "dueno") return { ok: false, mensaje: "Solo el dueño puede eliminar un mapa." };
  try {
    const mapa = await almacenMapas().obtener(empresaId, z.uuid().parse(mapaId));
    if (!mapa) return { ok: false, mensaje: "No encontré el mapa." };
    await almacenMapas().eliminar(mapa.id);
  } catch {
    return { ok: false, mensaje: "No se pudo eliminar el mapa." };
  }
  refresh();
  return { ok: true, mensaje: "Mapa eliminado." };
}

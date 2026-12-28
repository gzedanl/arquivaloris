"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { almacenSolvencia, ErrorSolvencia } from "@/lib/solvencia/datos";
import { validarBalance as validar } from "@/lib/solvencia/validar";
import type { Estado } from "../../acciones";

const error = (e: unknown): Estado => ({
  ok: false,
  mensaje: e instanceof ErrorSolvencia ? e.message : "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.",
});

export async function crearEvaluacion(empresaId: string, acepto: boolean, crudo: unknown): Promise<Estado & { id?: string }> {
  const acceso = await exigirAccesoServicio(empresaId, "solvencia");
  if (!acceso.puedeEditar) return { ok: false, mensaje: "Tu acceso es solo de lectura." };
  if (acepto !== true) return { ok: false, mensaje: "Para guardar hay que aceptar la autorización." };
  const v = validar(crudo);
  if (!v.ok) return v;
  try {
    const id = await almacenSolvencia().crear(empresaId, v.datos);
    return { ok: true, mensaje: "Balance guardado.", id };
  } catch (e) {
    return error(e);
  }
}

export async function corregirEvaluacion(empresaId: string, id: string, crudo: unknown): Promise<Estado> {
  const acceso = await exigirAccesoServicio(empresaId, "solvencia");
  if (!acceso.puedeEditar) return { ok: false, mensaje: "Tu acceso es solo de lectura." };
  if (!z.uuid().safeParse(id).success) return { ok: false, mensaje: "Balance no válido." };
  const v = validar(crudo);
  if (!v.ok) return v;
  try {
    await almacenSolvencia().corregir(empresaId, id, v.datos);
  } catch (e) {
    return error(e);
  }
  refresh();
  return { ok: true, mensaje: "Cifras guardadas. El resultado ya está actualizado." };
}

export async function eliminarEvaluacion(empresaId: string, id: string): Promise<Estado> {
  const { rol } = await exigirAccesoServicio(empresaId, "solvencia");
  if (rol !== "equipo" && rol !== "dueno") return { ok: false, mensaje: "Solo el dueño puede eliminar un balance." };
  if (!z.uuid().safeParse(id).success) return { ok: false, mensaje: "Balance no válido." };
  try {
    await almacenSolvencia().eliminar(empresaId, id);
  } catch (e) {
    return error(e);
  }
  refresh();
  return { ok: true, mensaje: "Balance eliminado." };
}

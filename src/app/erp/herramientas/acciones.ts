"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { almacenHerramientas } from "@/lib/erp/datos";
import { normalizarEstado, revisarHtml, type EstadoHerramienta, type ResultadoGuardar, type VersionActual } from "@/lib/erp/herramientas";
import type { EstadoForm } from "../acciones";

const uuid = z.union([z.uuid(), z.string().regex(/^[0-9a-f-]{36}$/)]);
const campo = (form: FormData, k: string) => String(form.get(k) ?? "").trim();

async function leerHtml(form: FormData): Promise<{ html: string } | { error: string }> {
  const archivo = form.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige el archivo .html de la herramienta." };
  if (!/\.html?$/i.test(archivo.name)) return { error: "El archivo debe terminar en .html." };
  const html = await archivo.text();
  const problema = revisarHtml(html);
  return problema ? { error: problema } : { html };
}

export async function crearHerramienta(_prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const d = z
    .object({ nombre: z.string().min(1).max(200), descripcion: z.string().max(1000) })
    .safeParse({ nombre: campo(form, "nombre"), descripcion: campo(form, "descripcion") });
  if (!d.success) return { ok: false, mensaje: "Ponle un nombre a la herramienta." };
  const leido = await leerHtml(form);
  if ("error" in leido) return { ok: false, mensaje: leido.error };
  let id: string;
  try {
    id = await almacenHerramientas().crear({ nombre: d.data.nombre, descripcion: d.data.descripcion || null, html: leido.html });
  } catch {
    return { ok: false, mensaje: "No se pudo guardar la herramienta." };
  }
  redirect(`/erp/herramientas/${id}`);
}

export async function reemplazarHtmlHerramienta(_prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const id = uuid.safeParse(campo(form, "id"));
  if (!id.success) return { ok: false, mensaje: "Herramienta no válida." };
  const leido = await leerHtml(form);
  if ("error" in leido) return { ok: false, mensaje: leido.error };
  try {
    await almacenHerramientas().reemplazarHtml(id.data, leido.html);
  } catch {
    return { ok: false, mensaje: "No se pudo reemplazar el archivo." };
  }
  refresh();
  return { ok: true, mensaje: "Archivo reemplazado. Los datos guardados se mantienen." };
}

/** Guarda el estado completo de la herramienta si nadie guardó desde `version`. No refresca la página. */
export async function guardarEstadoHerramienta(id: string, version: number, estado: unknown): Promise<ResultadoGuardar> {
  await exigirEquipo();
  const idOk = uuid.safeParse(id);
  const versionOk = z.number().int().min(0).safeParse(version);
  const estadoOk = normalizarEstado(estado);
  if (!idOk.success || !versionOk.success || !estadoOk) return { ok: false, conflicto: false, mensaje: "Los datos no son válidos o pesan demasiado." };
  try {
    return await almacenHerramientas().guardarEstado(idOk.data, versionOk.data, estadoOk);
  } catch {
    return { ok: false, conflicto: false, mensaje: "No se pudo guardar." };
  }
}

export async function versionActualHerramienta(id: string): Promise<VersionActual | null> {
  await exigirEquipo();
  const idOk = uuid.safeParse(id);
  if (!idOk.success) return null;
  return almacenHerramientas().versionActual(idOk.data);
}

/** Estado y versión vigentes, para que el visor no arranque con una copia guardada en el navegador. */
export async function estadoActualHerramienta(id: string): Promise<{ estado: EstadoHerramienta; version: number } | null> {
  await exigirEquipo();
  const idOk = uuid.safeParse(id);
  if (!idOk.success) return null;
  return almacenHerramientas().estadoActual(idOk.data);
}

/** Vuelve a una versión del historial guardándola como versión nueva (no se borra nada). */
export async function restaurarVersionHerramienta(id: string, version: number): Promise<EstadoForm> {
  await exigirEquipo();
  const idOk = uuid.safeParse(id);
  if (!idOk.success || !Number.isInteger(version)) return { ok: false, mensaje: "Versión no válida." };
  const almacen = almacenHerramientas();
  const [estado, actual] = await Promise.all([almacen.estadoDeVersion(idOk.data, version), almacen.versionActual(idOk.data)]);
  if (!estado || !actual) return { ok: false, mensaje: "No encontré esa versión." };
  const r = await almacen.guardarEstado(idOk.data, actual.version, estado);
  if (!r.ok) return { ok: false, mensaje: r.conflicto ? "Alguien guardó justo ahora. Vuelve a intentarlo." : r.mensaje };
  refresh();
  return { ok: true, mensaje: `Listo: la versión ${version} quedó como la versión ${r.version}.` };
}

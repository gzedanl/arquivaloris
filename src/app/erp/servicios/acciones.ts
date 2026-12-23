"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { almacenErp } from "@/lib/erp/datos";
import { almacenMapas } from "@/lib/mapa/datos";
import { cuestionarioSchema } from "@/lib/mapa/motor";
import { almacenNegociabilidad } from "@/lib/negociabilidad/datos";
import { modeloSchema as modeloNegociabilidadSchema } from "@/lib/negociabilidad/motor";
import { almacenServicios } from "@/lib/servicios";
import { ESTADOS_SERVICIO, IDS_CON_ACCESO, IDS_SERVICIO, NOMBRE_ESTADO_SERVICIO, ROLES_ACCESO, servicioPorId } from "@/lib/servicios/catalogo";
import { almacenSolvencia } from "@/lib/solvencia/datos";
import { modeloSchema } from "@/lib/solvencia/motor";
import { almacenTablero } from "@/lib/tablero/datos";
import type { EstadoForm } from "../acciones";

const uuid = z.uuid();
const campo = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
const error = (e: unknown): EstadoForm => ({ ok: false, mensaje: e instanceof Error ? e.message : "No se pudo guardar." });

/** UF opcional en formato chileno ("1.200,5" → 1200.5; vacío → null). */
const cuota = z
  .string()
  .transform((s) => s.replace(/\./g, "").replace(",", "."))
  .refine((s) => s === "" || (Number.isFinite(Number(s)) && Number(s) >= 0 && Number(s) <= 1e6))
  .transform((s) => (s === "" ? null : Number(s)));

const servicioSchema = z.object({
  estado: z.enum(ESTADOS_SERVICIO),
  inicio: z.iso.date(),
  cuotaUf: cuota,
  enlace: z.union([z.literal("").transform(() => null), z.url({ protocol: /^https$/ }).max(500)]),
});

/** Activa, pausa, termina o corrige un servicio de una empresa. */
export async function guardarServicio(empresaId: string, servicio: string, _prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const ids = z.object({ e: uuid, s: z.enum(IDS_SERVICIO) }).safeParse({ e: empresaId, s: servicio });
  const d = servicioSchema.safeParse(Object.fromEntries(["estado", "inicio", "cuotaUf", "enlace"].map((k) => [k, campo(form, k)])));
  if (!ids.success || !d.success) return { ok: false, mensaje: "Revisa la fecha, la cuota en UF y que el enlace empiece con https://." };
  try {
    if (ids.data.s === "tablero" && d.data.estado === "activo") {
      const tableros = await almacenTablero().listarTableros();
      if (!tableros.some((t) => t.empresaId === ids.data.e)) await almacenTablero().activarTablero(ids.data.e);
    }
    await almacenServicios().guardar(ids.data.e, ids.data.s, servicioPorId(ids.data.s)!.gratis ? { ...d.data, cuotaUf: null } : d.data);
  } catch (e) {
    return error(e);
  }
  refresh();
  return { ok: true, mensaje: `${servicioPorId(ids.data.s)!.nombre}: ${NOMBRE_ESTADO_SERVICIO[d.data.estado].toLowerCase()}.` };
}

export async function descartarSolicitud(id: string) {
  await exigirEquipo();
  await almacenServicios().descartarSolicitud(uuid.parse(id));
  refresh();
}

/** Invita a una persona del cliente a uno o más servicios activos. */
export async function invitarPersona(empresaId: string, _prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const d = z
    .object({ empresaId: uuid, correo: z.email(), nombre: z.string().min(1).max(200), rol: z.enum(ROLES_ACCESO), servicios: z.array(z.enum(IDS_CON_ACCESO)).min(1) })
    .safeParse({ empresaId, correo: campo(form, "correo").toLowerCase(), nombre: campo(form, "nombre"), rol: campo(form, "rol"), servicios: form.getAll("servicios") });
  if (!d.success) return { ok: false, mensaje: "Escribe nombre y correo, y marca al menos un servicio." };
  let mensaje: string;
  try {
    const [ficha, servicios] = await Promise.all([almacenErp().ficha(d.data.empresaId), almacenServicios().listar(d.data.empresaId)]);
    if (!ficha) return { ok: false, mensaje: "No encontré la empresa." };
    if (!d.data.servicios.every((s) => servicios.some((x) => x.servicio === s && x.estado === "activo")))
      return { ok: false, mensaje: "Solo se puede invitar a servicios activos." };
    mensaje = await almacenServicios().invitar({ ...d.data, empresa: ficha.nombre });
  } catch (e) {
    return error(e);
  }
  refresh();
  return { ok: true, mensaje };
}

/** Cambia el rol de una persona en un servicio; con rol vacío, le quita ese acceso. */
export async function cambiarAccesoPersona(empresaId: string, userId: string, servicio: string, rol: string) {
  await exigirEquipo();
  const d = z
    .object({ e: uuid, u: uuid, s: z.enum(IDS_CON_ACCESO), r: z.union([z.enum(ROLES_ACCESO), z.literal("").transform(() => null)]) })
    .parse({ e: empresaId, u: userId, s: servicio, r: rol });
  await almacenServicios().cambiarAcceso(d.e, d.u, d.s, d.r);
  refresh();
}

/** Lee un archivo .json subido y lo valida. Si algo falla, devuelve el mensaje para quien lo subió. */
async function leerJson<T>(form: FormData, esquema: z.ZodType<T>): Promise<{ ok: true; datos: T } | { ok: false; mensaje: string }> {
  const archivo = form.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, mensaje: "Elige el archivo .json." };
  if (archivo.size > 200_000) return { ok: false, mensaje: "El archivo pesa demasiado (máximo 200 KB)." };
  let crudo: unknown;
  try {
    crudo = JSON.parse(await archivo.text());
  } catch {
    return { ok: false, mensaje: "El archivo no es un JSON válido." };
  }
  const d = esquema.safeParse(crudo);
  if (d.success) return { ok: true, datos: d.data };
  const p = d.error.issues[0];
  return { ok: false, mensaje: `Revisa "${p.path.join(".") || "el archivo"}": ${p.message}` };
}

/** Publica una versión nueva del cuestionario del mapa. Los mapas ya creados conservan la suya. */
export async function publicarCuestionario(_prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const c = await leerJson(form, cuestionarioSchema);
  if (!c.ok) return c;
  try {
    await almacenMapas().publicarCuestionario(c.datos);
  } catch (e) {
    return error(e);
  }
  refresh();
  return { ok: true, mensaje: `Publicado: ${c.datos.bloques.length} bloques y ${c.datos.reglas.length} reglas.` };
}

/** Publica una versión nueva del modelo del Índice de solvencia. Los balances ya guardados conservan la suya. */
export async function publicarModeloSolvencia(_prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const m = await leerJson(form, modeloSchema);
  if (!m.ok) return m;
  try {
    await almacenSolvencia().publicarModelo(m.datos);
  } catch (e) {
    return error(e);
  }
  refresh();
  return { ok: true, mensaje: `Publicado: ${m.datos.niveles.length} niveles y ${m.datos.alertas.length} alertas.` };
}

/** Publica una versión nueva del Índice de negociabilidad. Los diagnósticos ya creados conservan la suya. */
export async function publicarModeloNegociabilidad(_prev: EstadoForm | null, form: FormData): Promise<EstadoForm> {
  await exigirEquipo();
  const m = await leerJson(form, modeloNegociabilidadSchema);
  if (!m.ok) return m;
  try {
    await almacenNegociabilidad().publicarModelo(m.datos);
  } catch (e) {
    return error(e);
  }
  refresh();
  return { ok: true, mensaje: `Publicado: ${m.datos.preguntas.length} preguntas y ${m.datos.verificaciones.length} verificaciones.` };
}

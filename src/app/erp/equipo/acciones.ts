"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { errorAlGuardarClave, revisarClave } from "@/lib/clave";
import { entorno, modoDemo } from "@/lib/entorno";
import { almacenEquipo } from "@/lib/erp/datos";
import { ROLES_EQUIPO, type CambiosIntegrante } from "@/lib/erp/equipo";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";
import type { Resultado } from "../_componentes/FormResultado";

const invitacion = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre.").max(120),
  correo: z.email("Correo inválido.").max(200).transform((s) => s.toLowerCase()),
  rol: z.enum(ROLES_EQUIPO),
});

async function exigirAdmin() {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") throw new Error("Solo un administrador puede cambiar el equipo.");
  return yo;
}

export async function invitarIntegrante(_prev: Resultado | null, form: FormData): Promise<Resultado> {
  try {
    await exigirAdmin();
    const d = invitacion.safeParse({ nombre: form.get("nombre"), correo: form.get("correo"), rol: form.get("rol") });
    if (!d.success) return { ok: false, mensaje: d.error.issues[0]?.message ?? "Revisa los datos." };
    const r = await almacenEquipo().invitar(d.data);
    refresh();
    return { ok: true, mensaje: r.mensaje };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo invitar." };
  }
}

const cambios = z
  .object({ rol: z.enum(ROLES_EQUIPO), recibeAvisos: z.boolean(), activo: z.boolean() })
  .partial()
  .strict();

export async function cambiarIntegrante(userId: string, c: CambiosIntegrante): Promise<Resultado> {
  try {
    await exigirAdmin();
    const id = z.union([z.uuid(), z.string().min(1).max(64)]).parse(userId);
    await almacenEquipo().actualizar(id, cambios.parse(c));
    refresh();
    return { ok: true, mensaje: "Guardado." };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo guardar." };
  }
}

/** Crea o cambia la clave de quien tiene la sesión abierta. */
export async function guardarMiClave(_prev: Resultado | null, form: FormData): Promise<Resultado> {
  await exigirEquipo();
  const clave = String(form.get("clave") ?? "");
  const problema = revisarClave(clave, String(form.get("repetida") ?? ""));
  if (problema) return { ok: false, mensaje: problema };
  if (modoDemo) return { ok: false, mensaje: "En modo demostración no hay claves." };
  const { error } = await (await clienteUsuario()).auth.updateUser({ password: clave });
  if (error) {
    console.error("[equipo] cambiar clave:", error.code ?? error.message);
    return { ok: false, mensaje: errorAlGuardarClave(error) };
  }
  return { ok: true, mensaje: "Clave guardada. Ya puedes entrar con tu correo y esta clave." };
}

/**
 * Genera un enlace de un solo uso para que un integrante cree su clave, sin enviar correo: el administrador se lo
 * pasa por un canal privado. Solo para integrantes activos de `equipo`; nunca para clientes ni inversionistas.
 */
export async function enlaceParaClave(userId: string): Promise<Resultado> {
  try {
    const yo = await exigirAdmin();
    if (modoDemo) return { ok: false, mensaje: "En modo demostración no hay claves." };
    const id = z.uuid().parse(userId);
    const svc = clienteServicio();
    const { data: integrante } = await svc.from("equipo").select("user_id").eq("user_id", id).eq("activo", true).maybeSingle();
    if (!integrante) return { ok: false, mensaje: "Esa persona no tiene acceso al equipo." };
    // El correo sale de la cuenta, no de la ficha: es el que identifica a quien va a entrar.
    const { data: cuenta, error: errorCuenta } = await svc.auth.admin.getUserById(id);
    if (errorCuenta || !cuenta.user?.email) return { ok: false, mensaje: "No se encontró la cuenta de esa persona." };
    const { data, error } = await svc.auth.admin.generateLink({ type: "recovery", email: cuenta.user.email });
    if (error || !data.properties) {
      console.error("[equipo] enlace para clave:", error?.code ?? error?.message);
      return { ok: false, mensaje: "No se pudo generar el enlace." };
    }
    console.info(`[equipo] ${yo.id} generó un enlace para crear clave de ${id}`);
    return {
      ok: true,
      mensaje: "Pásaselo en privado: quien lo abra puede entrar con su cuenta. Sirve una sola vez.",
      enlace: `${entorno.urlSitio}/panel/clave?codigo=${encodeURIComponent(data.properties.hashed_token)}`,
    };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo generar el enlace." };
  }
}

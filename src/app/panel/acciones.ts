"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { errorAlGuardarClave, revisarClave } from "@/lib/clave";
import { almacenPanel } from "@/lib/datos";
import { ESTADOS_COMERCIALES } from "@/lib/datos/tipos";
import { configSchema } from "@/lib/diagnostico/puntaje";
import { entorno, modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";

export async function cambiarEstado(empresaId: string, estado: string) {
  await exigirEquipo();
  const e = z.enum(ESTADOS_COMERCIALES).parse(estado);
  await almacenPanel().actualizarProspecto(z.uuid().parse(empresaId), { estado: e });
  refresh();
}

export async function guardarNotas(empresaId: string, form: FormData) {
  await exigirEquipo();
  const notas = z.string().max(5000).parse(form.get("notas") ?? "");
  await almacenPanel().actualizarProspecto(z.uuid().parse(empresaId), { notas });
  refresh();
}

export async function guardarAjustes(_prev: { mensaje: string; ok: boolean } | null, form: FormData) {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return { ok: false, mensaje: "Solo un administrador puede cambiar los pesos." };
  const num = (k: string) => Number(String(form.get(k) ?? "").replace(",", "."));
  const pesosPreguntas: Record<string, number> = {};
  const pesosPilares: Record<string, number> = {};
  for (const [k] of form.entries()) {
    if (k.startsWith("pq_")) pesosPreguntas[k.slice(3)] = num(k);
    if (k.startsWith("pp_")) pesosPilares[k.slice(3)] = num(k);
  }
  const parsed = configSchema.safeParse({
    pesosPreguntas,
    pesosPilares,
    reglas: {
      umbralPilarDebil: num("umbralPilarDebil"),
      umbralCalificado: num("umbralCalificado"),
      tramosObjetivo: form.getAll("tramosObjetivo").map(String),
    },
  });
  if (!parsed.success) return { ok: false, mensaje: "Revisa los valores: los pesos van de 0 a 10 y los umbrales dentro de su escala." };
  try {
    await almacenPanel().guardarConfig(parsed.data);
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo guardar." };
  }
  refresh();
  return { ok: true, mensaje: "Guardado. Los nuevos diagnósticos usan estos pesos; los anteriores conservan los suyos." };
}

export async function pedirEnlace(_prev: { mensaje: string } | null, form: FormData) {
  const correo = z.email().safeParse(String(form.get("correo") ?? "").trim().toLowerCase());
  if (!correo.success) return { mensaje: "Escribe un correo válido." };
  if (modoDemo) redirect("/panel");
  const sb = await clienteUsuario();
  // shouldCreateUser: false → solo entran cuentas creadas por un administrador en Supabase.
  await sb.auth.signInWithOtp({
    email: correo.data,
    options: { shouldCreateUser: false, emailRedirectTo: `${entorno.urlSitio}/auth/confirmar` },
  });
  // Misma respuesta exista o no la cuenta, para no revelar quién es del equipo.
  return { mensaje: "Si tu correo está habilitado, te llegará un enlace para entrar." };
}

/**
 * Ingreso con el código del correo, en vez del enlace. Lo necesita la app instalada en iPhone: el enlace se abre
 * en Safari, que no comparte la sesión con la app. El correo debe incluir {{ .Token }} (plantilla de Supabase).
 */
export async function entrarConCodigo(_prev: { mensaje: string } | null, form: FormData) {
  const correo = z.email().safeParse(String(form.get("correo") ?? "").trim().toLowerCase());
  const codigo = z.string().regex(/^\d{6,10}$/).safeParse(String(form.get("codigo") ?? "").replace(/\s/g, ""));
  if (!correo.success) return { mensaje: "Escribe un correo válido." };
  if (!codigo.success) return { mensaje: "Escribe el código tal como aparece en el correo, solo números." };
  if (modoDemo) redirect("/erp");
  const sb = await clienteUsuario();
  const { error } = await sb.auth.verifyOtp({ email: correo.data, token: codigo.data, type: "email" });
  if (error) return { mensaje: "El código no es válido o ya venció. Pide uno nuevo." };
  redirect("/erp");
}

/** Ingreso del equipo con correo y clave. La clave se crea en /erp/equipo o con el enlace de un administrador. */
export async function entrarConClave(_prev: { mensaje: string } | null, form: FormData) {
  const correo = z.email().safeParse(String(form.get("correo") ?? "").trim().toLowerCase());
  const clave = String(form.get("clave") ?? "");
  if (!correo.success) return { mensaje: "Escribe un correo válido." };
  if (!clave) return { mensaje: "Escribe tu clave." };
  if (modoDemo) redirect("/erp");
  const sb = await clienteUsuario();
  const { error } = await sb.auth.signInWithPassword({ email: correo.data, password: clave });
  if (error) {
    if (error.code === "over_request_rate_limit") return { mensaje: "Hubo demasiados intentos. Espera unos minutos y vuelve a probar." };
    if (error.code !== "invalid_credentials") console.error("[ingreso] clave:", error.code ?? error.message);
    // Mismo mensaje exista o no la cuenta, para no revelar quién es del equipo.
    return { mensaje: "El correo o la clave no son correctos." };
  }
  redirect("/erp");
}

/** Crea la clave con el enlace de un solo uso que generó un administrador. El código se gasta aquí, no al abrir la página. */
export async function crearClaveConEnlace(_prev: { mensaje: string } | null, form: FormData) {
  const codigo = z.string().min(1).max(200).safeParse(form.get("codigo"));
  const clave = String(form.get("clave") ?? "");
  const problema = revisarClave(clave, String(form.get("repetida") ?? ""));
  if (problema) return { mensaje: problema };
  if (!codigo.success) return { mensaje: "El enlace está incompleto. Pide uno nuevo a un administrador." };
  if (modoDemo) redirect("/erp");
  const sb = await clienteUsuario();
  const { error } = await sb.auth.verifyOtp({ token_hash: codigo.data, type: "recovery" });
  if (error) return { mensaje: "El enlace ya se usó o venció. Pide uno nuevo a un administrador." };
  await exigirEquipo();
  const { error: errorClave } = await sb.auth.updateUser({ password: clave });
  if (errorClave) {
    console.error("[ingreso] crear clave:", errorClave.code ?? errorClave.message);
    return { mensaje: `${errorAlGuardarClave(errorClave)} El enlace ya se usó, pero quedaste con la sesión abierta: crea la clave en /erp/equipo.` };
  }
  redirect("/erp");
}

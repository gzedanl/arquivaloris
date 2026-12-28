"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { entorno, supabaseConfigurado } from "@/lib/entorno";
import { correoHabilitado } from "@/lib/privadas/acceso";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";

const PAGINA = "financiero-kuponika";
const RUTA = "/financiero-kuponika";

export interface Estado {
  ok: boolean;
  mensaje: string;
  enlace?: string;
}

const correoValido = (v: FormDataEntryValue | null) => z.email().safeParse(String(v ?? "").trim().toLowerCase());

/** Enlace y código al correo. Solo sale si el correo está invitado o es del equipo; la respuesta es la misma siempre. */
export async function pedirEnlace(_prev: Estado | null, form: FormData): Promise<Estado> {
  const correo = correoValido(form.get("correo"));
  if (!correo.success) return { ok: false, mensaje: "Escribe un correo válido." };
  if (!supabaseConfigurado) return { ok: false, mensaje: "El sitio no está configurado." };
  if (await correoHabilitado(PAGINA, correo.data)) {
    const { error } = await (await clienteUsuario()).auth.signInWithOtp({
      email: correo.data,
      options: { shouldCreateUser: false, emailRedirectTo: `${entorno.urlSitio}/auth/confirmar?next=${RUTA}` },
    });
    if (error) console.error("[financiero-kuponika] enlace:", error.code ?? error.message);
  }
  return { ok: true, mensaje: "Si tu correo tiene acceso, te llegará un enlace y un código para entrar." };
}

export async function entrarConCodigo(_prev: Estado | null, form: FormData): Promise<Estado> {
  const correo = correoValido(form.get("correo"));
  const codigo = z.string().regex(/^\d{6,10}$/).safeParse(String(form.get("codigo") ?? "").replace(/\s/g, ""));
  if (!correo.success) return { ok: false, mensaje: "Escribe un correo válido." };
  if (!codigo.success) return { ok: false, mensaje: "Escribe el código tal como aparece en el correo, solo números." };
  const { error } = await (await clienteUsuario()).auth.verifyOtp({ email: correo.data, token: codigo.data, type: "email" });
  if (error) return { ok: false, mensaje: "El código no es válido o ya venció. Pide uno nuevo." };
  redirect(RUTA);
}

/** Destino del enlace personal que genera el equipo: el código se gasta al presionar el botón, no al abrir la página. */
export async function entrarConEnlace(_prev: Estado | null, form: FormData): Promise<Estado> {
  const codigo = z.string().min(10).max(200).safeParse(form.get("codigo"));
  if (!codigo.success) return { ok: false, mensaje: "El enlace está incompleto. Pide uno nuevo a quien te invitó." };
  const { error } = await (await clienteUsuario()).auth.verifyOtp({ token_hash: codigo.data, type: "magiclink" });
  if (error) return { ok: false, mensaje: "El enlace ya se usó o venció. Pide uno nuevo a quien te invitó, o entra con tu correo." };
  redirect(RUTA);
}

/** Cuenta (sin clave) para la persona invitada; si ya existe, la deja igual. */
async function asegurarCuenta(correo: string): Promise<void> {
  const svc = clienteServicio();
  const { data: existente, error } = await svc.rpc("sala_usuario_por_correo", { p_correo: correo });
  if (error) throw new Error(`buscar cuenta: ${error.message}`);
  if (existente) return;
  const { error: errorCrear } = await svc.auth.admin.createUser({ email: correo, email_confirm: true });
  if (errorCrear) throw new Error(`crear cuenta: ${errorCrear.message}`);
}

async function enlacePersonal(correo: string): Promise<string> {
  const { data, error } = await clienteServicio().auth.admin.generateLink({ type: "magiclink", email: correo });
  if (error || !data.properties) throw new Error(`crear enlace: ${error?.message ?? "sin respuesta"}`);
  return `${entorno.urlSitio}${RUTA}/entrar?codigo=${encodeURIComponent(data.properties.hashed_token)}`;
}

/** El equipo invita un correo: queda con acceso y recibe de vuelta un enlace personal para pasárselo. No envía correos. */
export async function invitar(_prev: Estado | null, form: FormData): Promise<Estado> {
  const yo = await exigirEquipo();
  const correo = correoValido(form.get("correo"));
  const nombre = z.string().trim().max(120).parse(String(form.get("nombre") ?? ""));
  if (!correo.success) return { ok: false, mensaje: "Escribe un correo válido." };
  try {
    const { error } = await clienteServicio()
      .from("paginas_invitados")
      .upsert({ pagina: PAGINA, correo: correo.data, nombre: nombre || null, activo: true, invitado_por: yo.id }, { onConflict: "pagina,correo" });
    if (error) throw new Error(error.message);
    await asegurarCuenta(correo.data);
    const enlace = await enlacePersonal(correo.data);
    console.info(`[financiero-kuponika] ${yo.id} invitó a ${correo.data}`);
    refresh();
    return { ok: true, mensaje: `${correo.data} tiene acceso. Pásale este enlace por un canal privado: sirve una vez y vence pronto.`, enlace };
  } catch (e) {
    console.error("[financiero-kuponika] invitar:", e);
    return { ok: false, mensaje: "No se pudo invitar. Inténtalo de nuevo." };
  }
}

export async function nuevoEnlace(correo: string): Promise<Estado> {
  await exigirEquipo();
  const c = z.email().safeParse(correo.trim().toLowerCase());
  if (!c.success) return { ok: false, mensaje: "Correo no válido." };
  const { data: inv } = await clienteServicio().from("paginas_invitados").select("activo").eq("pagina", PAGINA).eq("correo", c.data).maybeSingle();
  if (!inv?.activo) return { ok: false, mensaje: "Ese correo no tiene una invitación activa." };
  try {
    await asegurarCuenta(c.data);
    return { ok: true, mensaje: "Enlace nuevo: sirve una vez y vence pronto.", enlace: await enlacePersonal(c.data) };
  } catch (e) {
    console.error("[financiero-kuponika] enlace nuevo:", e);
    return { ok: false, mensaje: "No se pudo crear el enlace." };
  }
}

export async function cambiarAcceso(correo: string, activo: boolean): Promise<Estado> {
  await exigirEquipo();
  const c = z.email().safeParse(correo.trim().toLowerCase());
  if (!c.success) return { ok: false, mensaje: "Correo no válido." };
  const { error } = await clienteServicio().from("paginas_invitados").update({ activo }).eq("pagina", PAGINA).eq("correo", c.data);
  if (error) return { ok: false, mensaje: "No se pudo guardar." };
  refresh();
  return { ok: true, mensaje: activo ? "Acceso devuelto." : "Acceso quitado." };
}

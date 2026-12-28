"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { errorAlGuardarClave, revisarClave } from "@/lib/clave";
import { entorno, modoDemo } from "@/lib/entorno";
import { enviarIngresoCliente } from "@/lib/gratis/enlaces";
import { almacenServicios } from "@/lib/servicios";
import { exigirUsuarioCliente } from "@/lib/servicios/acceso";
import { IDS_SERVICIO } from "@/lib/servicios/catalogo";
import { clienteUsuario } from "@/lib/supabase/clientes";

export interface Estado {
  ok: boolean;
  mensaje: string;
}

export async function pedirEnlaceCliente(_prev: Estado | null, form: FormData): Promise<Estado> {
  const correo = z.email().safeParse(String(form.get("correo") ?? "").trim().toLowerCase());
  if (!correo.success) return { ok: false, mensaje: "Escribe un correo válido." };
  if (modoDemo) redirect("/cliente");
  if (entorno.resendApiKey) {
    // Después de responder: así tampoco la demora revela si la cuenta existe
    after(() => enviarIngresoCliente(correo.data).catch((e) => console.error("[cliente] enlace de ingreso:", e)));
  } else {
    const sb = await clienteUsuario();
    await sb.auth.signInWithOtp({
      email: correo.data,
      options: { shouldCreateUser: false, emailRedirectTo: `${entorno.urlSitio}/auth/confirmar?next=/cliente` },
    });
  }
  // Misma respuesta exista o no la cuenta, para no revelar quién es cliente
  return { ok: true, mensaje: "Si tu correo tiene acceso, te llegará un enlace para entrar." };
}

export async function entrarClienteConClave(_prev: Estado | null, form: FormData): Promise<Estado> {
  const correo = z.email().safeParse(String(form.get("correo") ?? "").trim().toLowerCase());
  const clave = String(form.get("clave") ?? "");
  if (!correo.success) return { ok: false, mensaje: "Escribe un correo válido." };
  if (!clave) return { ok: false, mensaje: "Escribe tu clave." };
  if (!modoDemo) {
    const { error } = await (await clienteUsuario()).auth.signInWithPassword({ email: correo.data, password: clave });
    if (error) {
      if (error.code === "over_request_rate_limit") return { ok: false, mensaje: "Hubo demasiados intentos. Espera unos minutos y vuelve a probar." };
      if (error.code !== "invalid_credentials") console.error("[cliente] clave:", error.code ?? error.message);
      return { ok: false, mensaje: "El correo o la clave no son correctos." };
    }
  }
  redirect("/cliente");
}

export async function guardarClaveCliente(_prev: Estado | null, form: FormData): Promise<Estado> {
  await exigirUsuarioCliente();
  const clave = String(form.get("clave") ?? "");
  const problema = revisarClave(clave, String(form.get("repetida") ?? ""));
  if (problema) return { ok: false, mensaje: problema };
  if (modoDemo) return { ok: false, mensaje: "En modo demostración no hay claves." };
  const { error } = await (await clienteUsuario()).auth.updateUser({ password: clave });
  if (error) {
    console.error("[cliente] guardar clave:", error.code ?? error.message);
    return { ok: false, mensaje: errorAlGuardarClave(error) };
  }
  return { ok: true, mensaje: "Clave guardada." };
}

export async function solicitarServicio(empresaId: string, servicio: string): Promise<Estado> {
  await exigirUsuarioCliente();
  const d = z.object({ e: z.uuid(), s: z.enum(IDS_SERVICIO) }).safeParse({ e: empresaId, s: servicio });
  if (!d.success) return { ok: false, mensaje: "Servicio no válido." };
  try {
    await almacenServicios().solicitar(d.data.e, d.data.s);
  } catch {
    return { ok: false, mensaje: "No se pudo enviar. Inténtalo de nuevo o escríbele a tu consultor." };
  }
  refresh();
  return { ok: true, mensaje: "Solicitud enviada." };
}

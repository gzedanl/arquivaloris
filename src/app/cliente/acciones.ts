"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { entorno, modoDemo } from "@/lib/entorno";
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
  const sb = await clienteUsuario();
  await sb.auth.signInWithOtp({
    email: correo.data,
    options: { shouldCreateUser: false, emailRedirectTo: `${entorno.urlSitio}/auth/confirmar?next=/cliente` },
  });
  // Misma respuesta exista o no la cuenta, para no revelar quién es cliente
  return { ok: true, mensaje: "Si tu correo tiene acceso, te llegará un enlace para entrar." };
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

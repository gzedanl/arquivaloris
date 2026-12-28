import "server-only";
import { connection } from "next/server";
import { supabaseConfigurado } from "@/lib/entorno";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";
import type { PaginaPrivada } from "./paginas";

export type Acceso =
  | { estado: "sin-configurar" }
  | { estado: "sin-sesion" }
  | { estado: "sin-acceso"; correo: string }
  | { estado: "ok"; userId: string; correo: string; esEquipo: boolean };

/**
 * ¿Quién pide la página y puede verla? Puede el equipo activo y quien tenga una invitación activa a esa página
 * con el mismo correo de su cuenta. La sesión se verifica con Supabase (getClaims valida el token).
 */
export async function accesoPagina(pagina: PaginaPrivada): Promise<Acceso> {
  await connection();
  if (!supabaseConfigurado) return { estado: "sin-configurar" };
  const { data } = await (await clienteUsuario()).auth.getClaims();
  const userId = data?.claims.sub;
  const correo = String(data?.claims.email ?? "").trim().toLowerCase();
  if (!userId || !correo) return { estado: "sin-sesion" };
  const svc = clienteServicio();
  const { data: eq } = await svc.from("equipo").select("user_id").eq("user_id", userId).eq("activo", true).maybeSingle();
  if (eq) return { estado: "ok", userId, correo, esEquipo: true };
  const { data: inv } = await svc.from("paginas_invitados").select("correo").eq("pagina", pagina).eq("correo", correo).eq("activo", true).maybeSingle();
  if (inv) return { estado: "ok", userId, correo, esEquipo: false };
  return { estado: "sin-acceso", correo };
}

/** ¿Este correo puede pedir un enlace de ingreso para la página? (equipo activo o invitación activa) */
export async function correoHabilitado(pagina: PaginaPrivada, correo: string): Promise<boolean> {
  const svc = clienteServicio();
  const { data: inv } = await svc.from("paginas_invitados").select("correo").eq("pagina", pagina).eq("correo", correo).eq("activo", true).maybeSingle();
  if (inv) return true;
  const { data: eq } = await svc.from("equipo").select("user_id").eq("correo", correo).eq("activo", true).maybeSingle();
  return Boolean(eq);
}

/** Anota la apertura (no detiene la página si falla). */
export async function registrarVista(pagina: PaginaPrivada, a: { userId: string; correo: string; esEquipo: boolean }) {
  const svc = clienteServicio();
  const ahora = new Date().toISOString();
  const r1 = await svc.from("paginas_vistas").insert({ pagina, user_id: a.userId, correo: a.correo });
  if (r1.error) console.error("[privadas] vista:", r1.error.message);
  if (!a.esEquipo) {
    const r2 = await svc.from("paginas_invitados").update({ ultimo_ingreso: ahora }).eq("pagina", pagina).eq("correo", a.correo);
    if (r2.error) console.error("[privadas] último ingreso:", r2.error.message);
  }
}

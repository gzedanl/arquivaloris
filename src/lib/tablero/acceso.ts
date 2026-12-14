import "server-only";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
import { modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";

export interface UsuarioTablero {
  id: string;
  nombre: string;
  correo: string;
  /** Integrante del equipo de la consultora: ve todas las empresas. */
  esEquipo: boolean;
}

export interface AccesoTablero {
  usuario: UsuarioTablero;
  /** Puede cargar datos, editar supuestos y registrar compromisos. */
  puedeEditar: boolean;
  rol: "equipo" | "dueno" | "editor" | "lector";
}

/**
 * Exige una sesión: equipo de la consultora o usuario de un cliente. Las políticas de acceso de la
 * base de datos protegen igual aunque esta verificación fallara.
 */
export const exigirUsuarioTablero = cache(async (): Promise<UsuarioTablero> => {
  await connection();
  if (modoDemo) return { id: "demo", nombre: "Modo demostración", correo: "demo@local", esEquipo: true };
  const sb = await clienteUsuario();
  const { data } = await sb.auth.getClaims();
  const uid = data?.claims.sub;
  if (!uid) redirect("/tablero/ingresar");
  const correo = String(data.claims.email ?? "");
  const { data: fila } = await sb.from("equipo").select("nombre").eq("user_id", uid).maybeSingle();
  return { id: uid, nombre: fila?.nombre ?? correo, correo, esEquipo: Boolean(fila) };
});

export const exigirAccesoTablero = cache(async (empresaId: string): Promise<AccesoTablero> => {
  const usuario = await exigirUsuarioTablero();
  if (!z.uuid().safeParse(empresaId).success) notFound();
  if (usuario.esEquipo) return { usuario, puedeEditar: true, rol: "equipo" };
  const sb = await clienteUsuario();
  const { data } = await sb.from("miembros_empresa").select("rol").eq("empresa_id", empresaId).eq("user_id", usuario.id).maybeSingle();
  if (!data) notFound();
  const rol = data.rol as AccesoTablero["rol"];
  return { usuario, puedeEditar: rol === "dueno" || rol === "editor", rol };
});

export async function exigirEquipoTablero(): Promise<UsuarioTablero> {
  const u = await exigirUsuarioTablero();
  if (!u.esEquipo) notFound();
  return u;
}

export async function exigirEdicion(empresaId: string): Promise<AccesoTablero> {
  const a = await exigirAccesoTablero(empresaId);
  if (!a.puedeEditar) throw new Error("Tu acceso a este tablero es solo de lectura.");
  return a;
}

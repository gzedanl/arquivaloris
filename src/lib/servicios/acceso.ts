import "server-only";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
import { modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { almacenServicios } from ".";
import type { RolAcceso, ServicioId } from "./catalogo";

export interface UsuarioCliente {
  id: string;
  correo: string;
  esEquipo: boolean;
}

/** Exige sesión en el área del cliente. Las políticas de la base protegen igual aunque esta verificación fallara. */
export const exigirUsuarioCliente = cache(async (): Promise<UsuarioCliente> => {
  await connection();
  if (modoDemo) return { id: "demo", correo: "Modo demostración", esEquipo: true };
  const sb = await clienteUsuario();
  const { data } = await sb.auth.getClaims();
  const id = data?.claims.sub;
  if (!id) redirect("/cliente/ingresar");
  // La tabla equipo solo la ve el propio equipo: si la fila aparece, es del equipo.
  const { data: fila } = await sb.from("equipo").select("user_id").eq("user_id", id).maybeSingle();
  return { id, correo: String(data.claims.email ?? ""), esEquipo: Boolean(fila) };
});

export interface AccesoServicio {
  usuario: UsuarioCliente;
  rol: RolAcceso | "equipo";
  puedeEditar: boolean;
}

/** Equipo, o persona del cliente con acceso a un servicio activo. Si no, 404. */
export const exigirAccesoServicio = cache(async (empresaId: string, servicio: ServicioId): Promise<AccesoServicio> => {
  const usuario = await exigirUsuarioCliente();
  if (!z.uuid().safeParse(empresaId).success) notFound();
  if (usuario.esEquipo) return { usuario, rol: "equipo", puedeEditar: true };
  const rol = await almacenServicios().rol(empresaId, servicio);
  if (!rol) notFound();
  return { usuario, rol, puedeEditar: rol !== "lector" };
});

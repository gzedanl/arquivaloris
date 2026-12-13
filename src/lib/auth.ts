import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";

export interface Integrante {
  id: string;
  nombre: string;
  correo: string;
  rol: "admin" | "consultor";
}

/**
 * Exige un integrante del equipo de la consultora. Si no hay sesión, lleva al ingreso.
 * Las políticas de acceso de la base de datos protegen igual aunque esta verificación falle.
 */
export async function exigirEquipo(): Promise<Integrante> {
  await connection(); // el panel siempre se arma en cada petición
  if (modoDemo) return { id: "demo", nombre: "Modo demostración", correo: "demo@local", rol: "admin" };
  const sb = await clienteUsuario();
  const { data } = await sb.auth.getClaims();
  const uid = data?.claims.sub;
  if (!uid) redirect("/panel/ingresar");
  const { data: fila } = await sb.from("equipo").select("nombre, correo, rol").eq("user_id", uid).maybeSingle();
  if (!fila) redirect("/panel/ingresar?error=sin-acceso");
  return { id: uid, nombre: fila.nombre, correo: fila.correo, rol: fila.rol };
}

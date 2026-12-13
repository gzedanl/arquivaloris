import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { entorno } from "@/lib/entorno";

/** Cliente con la clave secreta: SOLO en el servidor, nunca se envía al navegador. Salta las políticas de acceso. */
export function clienteServicio() {
  return createClient(entorno.supabaseUrl, entorno.supabaseClaveSecreta, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Cliente con la sesión del usuario que navega: las políticas de acceso aplican. */
export async function clienteUsuario() {
  const almacen = await cookies();
  return createServerClient(entorno.supabaseUrl, entorno.supabaseClavePublica, {
    cookies: {
      getAll: () => almacen.getAll(),
      setAll: (lista) => {
        try {
          lista.forEach(({ name, value, options }) => almacen.set(name, value, options));
        } catch {
          // Llamado desde un Server Component: el proxy se encarga de refrescar la sesión.
        }
      },
    },
  });
}

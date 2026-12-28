import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refresca la sesión de Supabase en las rutas del panel, el ERP y la sala. No autoriza: la autorización
 * ocurre en el servidor (exigirEquipo) y en las políticas de acceso de la base de datos.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let respuesta = NextResponse.next({ request });
  if (!url || !clave) return respuesta;

  const supabase = createServerClient(url, clave, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        respuesta = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getClaims();
  return respuesta;
}

export const config = { matcher: ["/panel/:path*", "/erp/:path*", "/api/erp/:path*", "/tablero/:path*", "/api/tablero/:path*", "/sala/:path*", "/api/sala/:path*", "/cliente/:path*", "/financiero-kuponika/:path*"] };

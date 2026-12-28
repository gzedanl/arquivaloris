import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { clienteUsuario } from "@/lib/supabase/clientes";

/** Destino del enlace de ingreso que envía Supabase. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const sb = await clienteUsuario();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;

  const { error } = code
    ? await sb.auth.exchangeCodeForSession(code)
    : tokenHash && tipo
      ? await sb.auth.verifyOtp({ token_hash: tokenHash, type: tipo })
      : { error: new Error("enlace incompleto") };

  // Destino después de entrar: solo rutas internas conocidas (evita redirecciones abiertas)
  const siguiente = url.searchParams.get("next") ?? "";
  const destino = /^\/(panel|erp|sala|cliente|financiero-kuponika)(\/[A-Za-z0-9/_-]*)?$/.test(siguiente) ? siguiente : "/panel";
  const ingreso = destino.startsWith("/financiero-kuponika") ? "/financiero-kuponika" : destino.startsWith("/sala") ? "/sala/ingresar" : destino.startsWith("/cliente") ? "/cliente/ingresar" : "/panel/ingresar";
  return NextResponse.redirect(new URL(error ? `${ingreso}?error=enlace` : destino, url.origin));
}

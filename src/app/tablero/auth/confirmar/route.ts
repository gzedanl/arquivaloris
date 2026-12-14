import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { clienteUsuario } from "@/lib/supabase/clientes";

/** Destino de los enlaces de ingreso e invitación del tablero. */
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

  return NextResponse.redirect(new URL(error ? "/tablero/ingresar?error=enlace" : "/tablero", url.origin));
}

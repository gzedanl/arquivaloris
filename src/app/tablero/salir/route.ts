import { NextResponse, type NextRequest } from "next/server";
import { clienteUsuario } from "@/lib/supabase/clientes";
import { modoDemo } from "@/lib/entorno";

export async function POST(req: NextRequest) {
  if (!modoDemo) await (await clienteUsuario()).auth.signOut();
  return NextResponse.redirect(new URL("/tablero/ingresar", req.nextUrl.origin), { status: 303 });
}

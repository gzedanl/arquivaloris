import { NextResponse, type NextRequest } from "next/server";
import { modoDemo } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";

export async function POST(req: NextRequest) {
  if (!modoDemo) await (await clienteUsuario()).auth.signOut();
  return NextResponse.redirect(new URL("/cliente/ingresar", req.nextUrl.origin), { status: 303 });
}

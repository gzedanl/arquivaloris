import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfigurado } from "@/lib/entorno";
import { clienteUsuario } from "@/lib/supabase/clientes";

export async function POST(req: NextRequest) {
  if (supabaseConfigurado) await (await clienteUsuario()).auth.signOut();
  return NextResponse.redirect(new URL("/financiero-kuponika", req.nextUrl.origin), { status: 303 });
}

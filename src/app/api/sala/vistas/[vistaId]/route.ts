import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseConfigurado } from "@/lib/entorno";
import { clienteServicio, clienteUsuario } from "@/lib/supabase/clientes";

/** Latido del visor: mientras el documento está a la vista, extiende la duración registrada. */
const MAX_HORAS = 4;

export async function POST(_req: Request, ctx: RouteContext<"/api/sala/vistas/[vistaId]">) {
  if (!supabaseConfigurado) return new NextResponse(null, { status: 503 });
  const { vistaId } = await ctx.params;
  const id = z.uuid().safeParse(vistaId);
  if (!id.success) return new NextResponse(null, { status: 404 });
  const sb = await clienteUsuario();
  const { data: claims } = await sb.auth.getClaims();
  const uid = claims?.claims.sub;
  if (!uid) return new NextResponse(null, { status: 401 });
  const desde = new Date(Date.now() - MAX_HORAS * 3600_000).toISOString();
  await clienteServicio()
    .from("sala_vistas")
    .update({ ultimo_latido: new Date().toISOString() })
    .eq("id", id.data)
    .eq("user_id", uid)
    .eq("tipo", "vista")
    .gt("inicio", desde);
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

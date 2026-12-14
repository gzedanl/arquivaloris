import { NextResponse } from "next/server";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { almacenPropuestas } from "@/lib/erp/datos";
import { generarPropuestaPdf, nombreArchivoPropuesta } from "@/lib/erp/pdf";

/** PDF de la propuesta para el equipo (con la sesión: las políticas de acceso aplican). */
export async function GET(_req: Request, ctx: RouteContext<"/api/erp/propuestas/[id]/pdf">) {
  await exigirEquipo();
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return new NextResponse(null, { status: 404 });
  const p = await almacenPropuestas().obtener(id);
  if (!p) return new NextResponse(null, { status: 404 });
  const pdf = await generarPropuestaPdf(p);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivoPropuesta(p)}"`,
      "Cache-Control": "no-store",
    },
  });
}

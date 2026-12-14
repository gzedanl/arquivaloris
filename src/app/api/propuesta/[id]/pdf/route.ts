import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { hashToken } from "@/lib/diagnostico/token";
import { almacenPropuestaPublica } from "@/lib/erp/datos";
import { generarPropuestaPdf, nombreArchivoPropuesta } from "@/lib/erp/pdf";

/** PDF de la propuesta para el cliente: solo con el token del enlace que se le envió. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/propuesta/[id]/pdf">) {
  const { id } = await ctx.params;
  const token = req.nextUrl.searchParams.get("t") ?? "";
  if (!z.uuid().safeParse(id).success || token.length < 20 || token.length > 100) return new NextResponse(null, { status: 404 });
  const p = await almacenPropuestaPublica().obtener(id, hashToken(token));
  if (!p) return new NextResponse(null, { status: 404 });
  const pdf = await generarPropuestaPdf(p);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivoPropuesta(p)}"`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

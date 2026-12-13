import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { almacenPublico } from "@/lib/datos";
import { hashToken } from "@/lib/diagnostico/token";
import { generarInformePdf } from "@/lib/informe/pdf";

const cuerpo = z.object({ token: z.string().min(20).max(100), empresa: z.string().max(160), nombre: z.string().max(120) });

/** Descarga del informe, solo después de que el empresario dejó sus datos y aceptó. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/diagnostico/[id]/pdf">) {
  const { id } = await ctx.params;
  const parsed = cuerpo.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !z.uuid().safeParse(id).success) return new NextResponse(null, { status: 400 });
  const diag = await almacenPublico().obtenerDiagnosticoConToken(id, hashToken(parsed.data.token));
  if (!diag || !diag.empresaId) return new NextResponse(null, { status: 404 });
  const pdf = await generarInformePdf({
    empresa: parsed.data.empresa,
    nombre: parsed.data.nombre,
    fecha: new Date(diag.createdAt),
    respuestas: diag.respuestas,
    resultado: diag.resultado,
  });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Diagnostico-Arquivaloris.pdf"',
      "Cache-Control": "no-store",
    },
  });
}

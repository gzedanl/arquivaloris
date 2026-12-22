import { NextResponse } from "next/server";
import { z } from "zod";
import { exigirAccesoServicio } from "@/lib/servicios/acceso";
import { almacenSolvencia } from "@/lib/solvencia/datos";
import { generarInformeSolvencia } from "@/lib/solvencia/informe";

/** Informe en PDF (con la sesión de quien navega: las políticas de acceso aplican). */
export async function GET(_req: Request, ctx: RouteContext<"/cliente/solvencia/[empresaId]/[evaluacionId]/informe">) {
  const { empresaId, evaluacionId } = await ctx.params;
  await exigirAccesoServicio(empresaId, "solvencia");
  const e = z.uuid().safeParse(evaluacionId).success ? await almacenSolvencia().obtener(empresaId, evaluacionId) : null;
  if (!e) return new NextResponse(null, { status: 404 });
  const pdf = await generarInformeSolvencia(e);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="indice-solvencia-${e.corte}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

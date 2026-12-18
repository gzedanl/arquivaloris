import { NextResponse, type NextRequest } from "next/server";
import { exigirAccesoTablero } from "@/lib/tablero/acceso";
import { cargarTablero } from "@/lib/tablero/datos";
import { finDeMes, sumarMeses } from "@/lib/tablero/fechas";
import { generarInformeTablero } from "@/lib/tablero/informe";

/** Informe mensual PDF. ?mes=AAAA-MM; por defecto, el último mes cerrado. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/tablero/[empresa]/informe">) {
  const { empresa } = await ctx.params;
  await exigirAccesoTablero(empresa);
  const t = await cargarTablero(empresa);
  if (!t?.analisis) return new NextResponse("Sin datos", { status: 404 });
  const a = t.analisis;
  const pedido = req.nextUrl.searchParams.get("mes");
  const mesCorte = a.corte.slice(0, 7);
  const cerrado = a.corte >= finDeMes(mesCorte) ? mesCorte : sumarMeses(mesCorte, -1);
  const mes = pedido && /^\d{4}-\d{2}$/.test(pedido) && a.meses.includes(pedido) ? pedido : a.meses.includes(cerrado) ? cerrado : mesCorte;
  const pdf = await generarInformeTablero({ ficha: t.ficha, datos: t.datos, analisis: a, mes });
  const nombre = `Informe-${t.ficha.perfil === "medio" ? "Margen-y-Audiencia" : "Margen-y-Caja"}-${mes}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${nombre}"`, "Cache-Control": "no-store" },
  });
}

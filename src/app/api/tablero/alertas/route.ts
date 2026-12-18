import { NextResponse, type NextRequest } from "next/server";
import { entorno, modoDemo, supabaseConfigurado } from "@/lib/entorno";
import { enviarCorreo, escapar } from "@/lib/informe/correo";
import { clienteServicio } from "@/lib/supabase/clientes";
import { calcularAlertas } from "@/lib/tablero/calculos/alertas";
import { analizar } from "@/lib/tablero/calculos/analisis";
import { configPerfil, perfilDe } from "@/lib/tablero/perfiles";
import { leerDatos } from "@/lib/tablero/datos/supabase";
import { fechaCorta } from "@/lib/tablero/fechas";
import { pesos } from "@/lib/tablero/formato";
import { normalizarSupuestos } from "@/lib/tablero/supuestos";

/**
 * Alertas semanales por correo (Vercel Cron, lunes 8:00 de Chile). Protegido con CRON_SECRET.
 * Avisa solo lo nuevo: cada alerta queda registrada en tmc_alertas y no se repite.
 */
export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) return new NextResponse(null, { status: 401 });
  if (modoDemo || !supabaseConfigurado) return NextResponse.json({ ok: false, motivo: "sin Supabase" });

  const sb = clienteServicio();
  const [{ data: tableros, error }, { data: equipo }] = await Promise.all([
    sb.from("tmc_tableros").select("empresa_id, perfil, supuestos, correos_alerta, es_ejemplo, empresas(nombre)").eq("es_ejemplo", false),
    sb.from("equipo").select("correo").eq("recibe_avisos", true).eq("activo", true),
  ]);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const correosEquipo = (equipo ?? []).map((e) => e.correo).concat(entorno.correosAviso);
  const resumen: { empresa: string; nuevas: number; enviado: boolean }[] = [];

  for (const t of tableros ?? []) {
    const nombre = (t.empresas as unknown as { nombre: string } | null)?.nombre ?? "Empresa";
    const supuestos = normalizarSupuestos(t.supuestos);
    const datos = await leerDatos(sb, t.empresa_id);
    const a = analizar(datos, supuestos, null, {}, perfilDe(t.perfil));
    if (!a) continue;
    const alertas = calcularAlertas(datos, supuestos, a.corte, a.caja);
    if (alertas.length === 0) continue;
    const { data: previas } = await sb.from("tmc_alertas").select("clave").eq("empresa_id", t.empresa_id).in("clave", alertas.map((x) => x.clave));
    const ya = new Set((previas ?? []).map((p) => p.clave));
    const nuevas = alertas.filter((x) => !ya.has(x.clave));
    if (nuevas.length === 0) continue;

    const enlace = `${entorno.urlSitio}/tablero/${t.empresa_id}`;
    const html = `
      <h2 style="font-family:Georgia,serif;color:#14213d">Alertas de la semana · ${escapar(nombre)}</h2>
      <p style="color:#4a5568">Datos al ${fechaCorta(a.corte)}.</p>
      <ul>${nuevas.map((x) => `<li><strong>${escapar(x.titulo)}</strong> (${pesos(x.monto)})<br><span style="color:#4a5568">${escapar(x.detalle)}</span></li>`).join("")}</ul>
      <p><a href="${enlace}">Abrir el tablero</a></p>`;
    const para = [...new Set([...(t.correos_alerta ?? []), ...correosEquipo])];
    const enviado = await enviarCorreo({ para, asunto: `${perfilDe(t.perfil) === "medio" ? configPerfil("medio").producto : "Margen y Caja"} · ${nuevas.length} alerta(s) para ${nombre}`, html });
    // Si el correo no salió, no se registran: se reintentan la próxima semana.
    if (enviado) {
      await sb.from("tmc_alertas").insert(
        nuevas.map((x) => ({ empresa_id: t.empresa_id, clave: x.clave, tipo: x.tipo, titulo: x.titulo, detalle: x.detalle, monto: Math.round(x.monto), enviada_at: new Date().toISOString() })),
      );
    }
    resumen.push({ empresa: nombre, nuevas: nuevas.length, enviado });
  }
  return NextResponse.json({ ok: true, resumen });
}

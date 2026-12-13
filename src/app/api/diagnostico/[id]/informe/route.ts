import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { almacenPublico } from "@/lib/datos";
import { CONSENTIMIENTO } from "@/lib/diagnostico/consentimiento";
import { hashToken } from "@/lib/diagnostico/token";
import { enviarCorreo, escapar } from "@/lib/informe/correo";
import { generarInformePdf } from "@/lib/informe/pdf";
import { entorno } from "@/lib/entorno";

const cuerpo = z.object({
  token: z.string().min(20).max(100),
  consentimiento: z.literal(true),
  prospecto: z.object({
    nombre: z.string().trim().min(2).max(120),
    correo: z.email().max(200),
    telefono: z.string().trim().min(6).max(30),
    cargo: z.string().trim().max(80).optional(),
    empresa: z.string().trim().min(2).max(160),
    rut: z.string().trim().max(15).optional(),
  }),
});

export async function POST(req: NextRequest, ctx: RouteContext<"/api/diagnostico/[id]/informe">) {
  const { id } = await ctx.params;
  const parsed = cuerpo.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !z.uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Revisa tus datos y acepta el uso de tus datos para recibir el informe." }, { status: 400 });
  }
  const { token, prospecto } = parsed.data;
  const almacen = almacenPublico();
  const diag = await almacen.obtenerDiagnosticoConToken(id, hashToken(token));
  if (!diag) return NextResponse.json({ error: "Diagnóstico no encontrado." }, { status: 404 });

  await almacen.capturarProspecto({ diagnosticoId: id, prospecto, consentimientoVersion: CONSENTIMIENTO.version });

  const pdf = await generarInformePdf({
    empresa: prospecto.empresa,
    nombre: prospecto.nombre,
    fecha: new Date(diag.createdAt),
    respuestas: diag.respuestas,
    resultado: diag.resultado,
  });

  const r = diag.resultado;
  const enviado = await enviarCorreo({
    para: [prospecto.correo],
    asunto: `Tu diagnóstico Arquivaloris: Financiable ${r.puntajes.financiable} · Operable ${r.puntajes.operable}`,
    html: `<p>Hola ${escapar(prospecto.nombre)}:</p>
<p>Adjuntamos el informe del diagnóstico de <b>${escapar(prospecto.empresa)}</b>.</p>
<p>Puntaje Financiable: <b>${r.puntajes.financiable}/100</b><br>Puntaje Operable: <b>${r.puntajes.operable}/100</b></p>
<p>Siguiente paso recomendado: <b>${escapar(r.recomendaciones[0]?.titulo ?? "")}</b>. Si quieres revisarlo con nosotros, responde este correo.</p>
<p>Equipo Arquivaloris</p>`,
    adjuntos: [{ nombre: "Diagnostico-Arquivaloris.pdf", contenido: pdf }],
  });
  if (enviado) {
    await almacen.marcarInformeEnviado(id);
    await almacen.registrarEvento("informe_enviado", { diagnosticoId: id });
  }

  if (r.calificado) {
    const equipo = await almacen.correosAviso();
    await enviarCorreo({
      para: equipo,
      asunto: `Prospecto calificado: ${prospecto.empresa} (F ${r.puntajes.financiable} · O ${r.puntajes.operable})`,
      html: `<p><b>${escapar(prospecto.empresa)}</b> completó el diagnóstico.</p>
<p>${escapar(prospecto.nombre)} · ${escapar(prospecto.correo)} · ${escapar(prospecto.telefono)}</p>
<p>Financiable ${r.puntajes.financiable} · Operable ${r.puntajes.operable}<br>Recomendación: ${escapar(r.recomendaciones.map((x) => x.titulo).join(", "))}</p>
<p><a href="${entorno.urlSitio}/panel">Abrir el panel de prospectos</a></p>`,
    });
  }

  return NextResponse.json({ enviado });
}

import { NextResponse, type NextRequest } from "next/server";
import { almacenPublico } from "@/lib/datos";
import { almacenSolicitudes } from "@/lib/erp/datos";
import { nombreDesafio, solicitudSchema } from "@/lib/erp/solicitud";
import { enviarCorreo, escapar } from "@/lib/informe/correo";
import { entorno } from "@/lib/entorno";

/**
 * Formulario de contacto de la landing: crea (o reactiva) la oportunidad en el pipeline del ERP,
 * deja una tarea para responder hoy y avisa al equipo por correo.
 */
export async function POST(req: NextRequest) {
  const parsed = solicitudSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Revisa los campos obligatorios." }, { status: 400 });
  const { sitio_web, ...s } = parsed.data;
  // A un bot le respondemos como si hubiera funcionado, para que no insista.
  if (sitio_web) return NextResponse.json({ ok: true });

  const { empresaId, nueva } = await almacenSolicitudes().registrar(s);

  const equipo = await almacenPublico().correosAviso();
  await enviarCorreo({
    para: equipo,
    asunto: `${nueva ? "Nueva solicitud" : "Nueva solicitud (empresa existente)"} desde la web: ${s.empresa}`,
    html: `<p><b>${escapar(s.empresa)}</b> pidió una conversación desde la landing.</p>
<p>${escapar(s.nombre)} · ${escapar(s.cargo)} · ${escapar(s.correo)}</p>
<p>Desafío: ${escapar(nombreDesafio(s.desafio))}</p>
${s.mensaje ? `<p>Mensaje:<br>${escapar(s.mensaje).replace(/\n/g, "<br>")}</p>` : ""}
<p><a href="${entorno.urlSitio}/erp/empresas/${empresaId}">Abrir la ficha en el ERP</a></p>`,
  });

  return NextResponse.json({ ok: true });
}

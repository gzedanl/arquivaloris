import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { almacenPublico } from "@/lib/datos";
import { VERSION_PREGUNTAS } from "@/lib/diagnostico/preguntas";
import { calcularResultado, respuestasSchema } from "@/lib/diagnostico/puntaje";
import { hashToken, nuevoToken } from "@/lib/diagnostico/token";

const cuerpo = z.object({
  respuestas: respuestasSchema,
  sesion: z.string().max(64).optional(),
  origen: z.string().max(120).nullish(),
  /** Campo trampa: los humanos no lo ven; si viene con algo, es un bot. */
  sitio_web: z.string().max(200).optional(),
});

export async function POST(req: NextRequest) {
  const parsed = cuerpo.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Respuestas incompletas o inválidas." }, { status: 400 });
  const { respuestas, sesion, origen, sitio_web } = parsed.data;
  if (sitio_web) return NextResponse.json({ error: "No se pudo procesar." }, { status: 400 });

  const almacen = almacenPublico();
  const config = await almacen.obtenerConfig();
  // El puntaje se calcula siempre en el servidor: lo que mande el navegador no cuenta.
  const resultado = calcularResultado(respuestas, config);
  const token = nuevoToken();
  const id = await almacen.guardarDiagnostico({
    respuestas,
    resultado,
    config,
    versionPreguntas: VERSION_PREGUNTAS,
    tokenHash: hashToken(token),
    origen: origen ?? null,
  });
  await almacen.registrarEvento("completado", { sesion, diagnosticoId: id, origen });

  // Al navegador no le mostramos si quedó "calificado": es un dato interno.
  const publico: Partial<typeof resultado> = { ...resultado };
  delete publico.calificado;
  return NextResponse.json({ id, token, resultado: publico });
}

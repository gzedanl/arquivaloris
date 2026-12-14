"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { almacenPublico } from "@/lib/datos";
import { hashToken } from "@/lib/diagnostico/token";
import { entorno } from "@/lib/entorno";
import { almacenPropuestaPublica } from "@/lib/erp/datos";
import { enviarCorreo, escapar } from "@/lib/informe/correo";

export interface EstadoRespuesta {
  ok: boolean;
  mensaje: string;
}

const MENSAJES: Record<string, string> = {
  "propuesta vencida": "La propuesta venció. Escríbenos y te enviamos una vigente.",
  "faltan nombre y RUT": "Para aceptar, escribe tu nombre y el RUT de la empresa.",
};

/** Respuesta del cliente desde el enlace: acepta (con nombre, RUT y cargo) o rechaza. */
export async function responderPropuesta(id: string, token: string, _prev: EstadoRespuesta | null, form: FormData): Promise<EstadoRespuesta> {
  const acepta = form.get("respuesta") === "aceptar";
  const d = z
    .object({
      id: z.uuid(),
      token: z.string().min(20).max(100),
      nombre: z.string().trim().max(200),
      rut: z.string().trim().max(20),
      cargo: z.string().trim().max(100),
      motivo: z.string().trim().max(1000),
      conforme: z.boolean(),
    })
    .safeParse({
      id,
      token,
      nombre: String(form.get("nombre") ?? ""),
      rut: String(form.get("rut") ?? ""),
      cargo: String(form.get("cargo") ?? ""),
      motivo: String(form.get("motivo") ?? ""),
      conforme: form.get("conforme") === "si",
    });
  if (!d.success) return { ok: false, mensaje: "Revisa los datos." };
  if (acepta && (!d.data.nombre || !d.data.rut)) return { ok: false, mensaje: MENSAJES["faltan nombre y RUT"] };
  if (acepta && !d.data.conforme) return { ok: false, mensaje: "Marca la casilla para confirmar que aceptas en nombre de la empresa." };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null;
  const publica = almacenPropuestaPublica();
  let resultado: string;
  try {
    resultado = await publica.responder({
      id: d.data.id,
      tokenHash: hashToken(d.data.token),
      acepta,
      nombre: d.data.nombre,
      rut: d.data.rut,
      cargo: d.data.cargo || null,
      motivo: d.data.motivo || null,
      ip,
    });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return { ok: false, mensaje: MENSAJES[m] ?? "No pudimos registrar tu respuesta. Intenta de nuevo o escríbenos." };
  }

  // Aviso al equipo (si no hay correo configurado, no se envía y no pasa nada)
  const p = await publica.obtener(d.data.id, hashToken(d.data.token));
  if (p) {
    const para = await almacenPublico().correosAviso();
    await enviarCorreo({
      para,
      asunto: `Propuesta N° ${p.numero} ${resultado} por ${p.empresa}`,
      html: `<div style="font-family:Arial,sans-serif;color:#0B1B3A">
        <p><strong>${escapar(p.empresa)}</strong> ${resultado === "aceptada" ? "aceptó" : "rechazó"} la propuesta "${escapar(p.titulo)}".</p>
        ${acepta ? `<p>Aceptó ${escapar(d.data.nombre)}, RUT ${escapar(d.data.rut)}${d.data.cargo ? `, ${escapar(d.data.cargo)}` : ""}.</p>` : ""}
        ${!acepta && d.data.motivo ? `<p>Motivo: ${escapar(d.data.motivo)}</p>` : ""}
        <p><a href="${escapar(`${entorno.urlSitio}/erp/propuestas/${p.id}`)}">Ver en el ERP</a></p></div>`,
    }).catch(() => false);
  }
  refresh();
  return { ok: true, mensaje: resultado === "aceptada" ? "¡Gracias! Quedó aceptada." : "Gracias por tu respuesta." };
}

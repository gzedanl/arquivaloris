import "server-only";
import { entorno } from "@/lib/entorno";

export interface Correo {
  para: string[];
  asunto: string;
  html: string;
  adjuntos?: { nombre: string; contenido: Buffer }[];
}

/**
 * Envía un correo con Resend (API HTTP). Si no hay RESEND_API_KEY, no envía y devuelve false:
 * el sitio sigue funcionando y el informe se puede descargar desde la pantalla de resultado.
 */
export async function enviarCorreo(c: Correo): Promise<boolean> {
  if (!entorno.resendApiKey || c.para.length === 0) {
    console.info(`[correo] sin proveedor configurado; no se envía "${c.asunto}"`);
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${entorno.resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: entorno.correoRemitente,
      to: c.para,
      subject: c.asunto,
      html: c.html,
      attachments: c.adjuntos?.map((a) => ({ filename: a.nombre, content: a.contenido.toString("base64") })),
    }),
  });
  if (!res.ok) {
    console.error(`[correo] Resend respondió ${res.status}: ${await res.text()}`);
    return false;
  }
  return true;
}

export const escapar = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

import "server-only";
import { createDecipheriv } from "node:crypto";
import { gunzipSync } from "node:zlib";

/**
 * Las páginas privadas se guardan en el repositorio cifradas (AES-256-GCM sobre el HTML comprimido), porque el
 * repositorio es público. La clave vive solo en Vercel (PAGINAS_PRIVADAS_CLAVE, 32 bytes en base64).
 * Formato: "v1:" + base64(iv de 12 bytes | etiqueta de 16 bytes | texto cifrado).
 */
export function descifrarPagina(cifrado: string): string {
  const clave = Buffer.from(process.env.PAGINAS_PRIVADAS_CLAVE ?? "", "base64");
  if (clave.length !== 32) throw new Error("Falta PAGINAS_PRIVADAS_CLAVE (32 bytes en base64).");
  if (!cifrado.startsWith("v1:")) throw new Error("Formato de página cifrada desconocido.");
  const datos = Buffer.from(cifrado.slice(3), "base64");
  const descifrador = createDecipheriv("aes-256-gcm", clave, datos.subarray(0, 12));
  descifrador.setAuthTag(datos.subarray(12, 28));
  const comprimido = Buffer.concat([descifrador.update(datos.subarray(28)), descifrador.final()]);
  return gunzipSync(comprimido).toString("utf8");
}

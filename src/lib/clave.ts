import type { AuthError } from "@supabase/supabase-js";

/** Largo de la clave del equipo. El máximo es el de bcrypt, que ignora lo que pasa de 72 bytes. */
export const CLAVE_MIN = 10;
const CLAVE_MAX_BYTES = 72;

/** Revisa la clave nueva y su repetición. Devuelve el mensaje de error, o null si está bien. */
export function revisarClave(clave: string, repetida: string): string | null {
  if (clave.length < CLAVE_MIN) return `La clave debe tener al menos ${CLAVE_MIN} caracteres.`;
  if (new TextEncoder().encode(clave).length > CLAVE_MAX_BYTES) return "La clave es demasiado larga.";
  if (clave !== repetida) return "Las dos claves no coinciden.";
  return null;
}

/** Explica por qué Supabase no guardó la clave. */
export function errorAlGuardarClave(error: Pick<AuthError, "code">): string {
  if (error.code === "same_password") return "Esa ya es tu clave actual. Escribe una distinta.";
  if (error.code === "weak_password") return "Esa clave es fácil de adivinar. Prueba con una más larga o menos común.";
  if (error.code === "reauthentication_needed") return "Por seguridad, sal y vuelve a entrar antes de cambiar la clave.";
  return "No se pudo guardar la clave. Intenta de nuevo.";
}

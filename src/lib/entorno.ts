import "server-only";

/**
 * Configuración por variables de entorno.
 *
 * Sin Supabase configurado y fuera de producción, la app corre en "modo demostración":
 * guarda todo en memoria y el panel no pide ingreso. Nunca se activa en producción.
 */
export const entorno = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseClavePublica: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  supabaseClaveSecreta: process.env.SUPABASE_SECRET_KEY ?? "",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  correoRemitente: process.env.CORREO_REMITENTE ?? "Arquivaloris <diagnostico@arquivaloris.com>",
  /** Correos que reciben el aviso de prospecto calificado si la tabla equipo no tiene a nadie. */
  correosAviso: (process.env.CORREOS_AVISO ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  urlSitio: process.env.NEXT_PUBLIC_URL_SITIO ?? "http://localhost:3000",
};

export const supabaseConfigurado = Boolean(
  entorno.supabaseUrl && entorno.supabaseClavePublica && entorno.supabaseClaveSecreta,
);

export const modoDemo = !supabaseConfigurado && process.env.NODE_ENV !== "production";

export function exigirConfiguracion() {
  if (!supabaseConfigurado && !modoDemo) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY o SUPABASE_SECRET_KEY.",
    );
  }
}

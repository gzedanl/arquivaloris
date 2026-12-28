/**
 * Dominio del sitio (sin protocolo): la landing y todas las áreas privadas. Debe coincidir con
 * NEXT_PUBLIC_URL_SITIO y con la Site URL de Supabase. arquivaloris.com ya redirige a www en Vercel.
 */
export const HOST_SITIO = "www.arquivaloris.com";

/**
 * Dominios donde el ERP se puede instalar como app. La app queda ligada al dominio desde donde se instala,
 * así que solo se ofrece en el definitivo (y en localhost, para probarla).
 */
export function permiteInstalar(host: string) {
  const nombre = host.split(":")[0].toLowerCase();
  return nombre === HOST_SITIO || nombre === "localhost";
}

/** Origen de las direcciones canónicas, el sitemap y robots.txt. */
export const URL_CANONICA = `https://${HOST_SITIO}`;

/**
 * Áreas que no deben aparecer en buscadores. next.config.ts les agrega la cabecera X-Robots-Tag: noindex.
 * No se bloquean en robots.txt: si el buscador no puede abrir la página, nunca ve el noindex y puede listarla igual.
 */
export const AREAS_SIN_INDEXAR = ["/panel", "/erp", "/sala", "/tablero", "/cliente", "/propuesta", "/auth"];

/**
 * Correo donde se pide ver, corregir o eliminar datos personales. Aparece en la política de privacidad y en todos los
 * textos de consentimiento: si cambia, subir la versión de cada uno. Tiene que ser una casilla que alguien revise.
 */
export const CORREO_PRIVACIDAD = "contacto@arquivaloris.cl";

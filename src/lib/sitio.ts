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

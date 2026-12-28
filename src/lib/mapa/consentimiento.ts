import { CORREO_PRIVACIDAD } from "@/lib/sitio";

/** Texto que se acepta al crear un mapa. Si cambia, sube la versión: queda registrada en cada mapa. */
export const CONSENTIMIENTO_MAPA = {
  version: "2026-12-mapa-v2",
  texto:
    "La empresa autoriza a Arquivaloris a guardar estas respuestas para elaborar el mapa y asesorarla. " +
    "Las ven el equipo de Arquivaloris y las personas de la empresa con acceso a este servicio. " +
    `La empresa puede eliminar el mapa cuando quiera, aquí o escribiendo a ${CORREO_PRIVACIDAD} (Ley 21.719).`,
};

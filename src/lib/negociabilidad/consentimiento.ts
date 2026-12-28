import { CORREO_PRIVACIDAD } from "@/lib/sitio";

/** Texto que se acepta al crear un diagnóstico. Si cambia, sube la versión: queda registrada en cada uno. */
export const CONSENTIMIENTO_NEGOCIABILIDAD = {
  version: "2026-12-negociabilidad-v2",
  texto:
    "La empresa autoriza a Arquivaloris a guardar estas respuestas para calcular el índice y asesorarla. " +
    "Las ven el equipo de Arquivaloris y las personas de la empresa con acceso a este servicio. " +
    `La empresa puede eliminarlas cuando quiera, aquí o escribiendo a ${CORREO_PRIVACIDAD}.`,
};

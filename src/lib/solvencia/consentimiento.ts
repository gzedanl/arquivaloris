import { CORREO_PRIVACIDAD } from "@/lib/sitio";

/** Texto que se acepta al guardar un balance. Si cambia, sube la versión: queda registrada en cada evaluación. */
export const CONSENTIMIENTO_SOLVENCIA = {
  version: "2026-12-solvencia-v2",
  texto:
    "La empresa autoriza a Arquivaloris a guardar estas cifras para calcular el índice y asesorarla. " +
    "Las ven el equipo de Arquivaloris y las personas de la empresa con acceso a este servicio. " +
    `La empresa puede eliminarlas cuando quiera, aquí o escribiendo a ${CORREO_PRIVACIDAD}.`,
};

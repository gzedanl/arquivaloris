import { CORREO_PRIVACIDAD } from "@/lib/sitio";

/** Texto que acepta el empresario. Si cambia, sube la versión: queda registrada en cada diagnóstico. */
export const CONSENTIMIENTO = {
  version: "2026-12-v2",
  texto:
    "Acepto que Arquivaloris guarde mis datos de contacto y mis respuestas para enviarme este informe y contactarme sobre sus servicios. " +
    `Puedo pedir que se eliminen en cualquier momento escribiendo a ${CORREO_PRIVACIDAD} (Ley 21.719).`,
};

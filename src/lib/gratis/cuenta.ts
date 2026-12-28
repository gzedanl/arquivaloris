import { z } from "zod";
import { CORREO_PRIVACIDAD } from "@/lib/sitio";

/** Aplicaciones que se pueden probar sin cuenta. Son las `gratis` del catálogo (una prueba lo verifica). */
export const HERRAMIENTAS = ["mapa", "solvencia", "capital"] as const;
export type Herramienta = (typeof HERRAMIENTAS)[number];

/** Texto que se acepta al crear la cuenta. Si cambia, sube la versión: queda registrada en cada registro. */
export const CONSENTIMIENTO_CUENTA = {
  version: "2026-12-cuenta-v2",
  texto:
    "Autorizo a Arquivaloris a guardar mis datos de contacto y las respuestas o cifras que ingresé, para mostrarme mis resultados y contactarme sobre sus servicios. " +
    "Las ve el equipo de Arquivaloris y las personas a las que mi empresa dé acceso. " +
    `Puedo pedir que se eliminen cuando quiera escribiendo a ${CORREO_PRIVACIDAD} (Ley 21.719).`,
};

export const cuentaSchema = z.object({
  nombre: z.string().trim().min(2, "Escribe tu nombre.").max(120),
  empresa: z.string().trim().min(2, "Escribe el nombre de tu empresa.").max(160),
  correo: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Escribe un correo válido.").max(200)),
  telefono: z
    .string()
    .trim()
    .max(40)
    .regex(/^\+?[\d\s()-]+$/, "Escribe un teléfono válido.")
    .refine((t) => t.replace(/\D/g, "").length >= 8, "Escribe un teléfono válido."),
  acepto: z.literal("on", "Para crear la cuenta hay que aceptar la autorización."),
  herramienta: z.enum(HERRAMIENTAS),
});
export type DatosCuenta = Omit<z.output<typeof cuentaSchema>, "acepto">;

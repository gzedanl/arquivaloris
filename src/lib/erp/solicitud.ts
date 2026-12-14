import { z } from "zod";

/** Desafíos del formulario de contacto de la landing (valores del <select id="campo-desafio">). */
export const DESAFIOS_LANDING = {
  "margen-caja": { nombre: "Rentabilidad, márgenes o liquidez (Margen y Caja)", servicio: "margen_caja" },
  inteligencia: { nombre: "Información dispersa y control de gestión (Inteligencia Empresarial)", servicio: "otro" },
  ejecucion: { nombre: "Procesos manuales y ejecución estratégica (Ejecución Inteligente)", servicio: "otro" },
  integral: { nombre: "Evaluación integral de valor empresarial", servicio: "valorizacion" },
} as const;
export type DesafioLanding = keyof typeof DESAFIOS_LANDING;

export const nombreDesafio = (id: string | null | undefined) =>
  id && id in DESAFIOS_LANDING ? DESAFIOS_LANDING[id as DesafioLanding].nombre : (id ?? "");

export const solicitudSchema = z.object({
  nombre: z.string().trim().min(2).max(120),
  empresa: z.string().trim().min(2).max(160),
  cargo: z.string().trim().min(2).max(80),
  correo: z.email().max(200).transform((s) => s.toLowerCase()),
  desafio: z.enum(Object.keys(DESAFIOS_LANDING) as [DesafioLanding, ...DesafioLanding[]]),
  mensaje: z.string().trim().max(3000).optional().default(""),
  /** Campo trampa: oculto para las personas; si viene con algo, es un bot. */
  sitio_web: z.string().max(200).optional(),
});
export type Solicitud = z.output<typeof solicitudSchema>;

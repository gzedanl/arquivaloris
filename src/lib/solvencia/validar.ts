import { z } from "zod";
import { hoyChile } from "@/lib/erp/pipeline";
import type { DatosEvaluacion } from "./datos";
import { cifrasSchema, IDS_MONEDA } from "./motor";

/** Revisa un balance que llega del navegador. */
export function validarBalance(crudo: unknown): { ok: true; datos: DatosEvaluacion } | { ok: false; mensaje: string } {
  const d = z
    .object({
      corte: z.iso.date("Escribe la fecha del balance.").refine((f) => f <= hoyChile(), "La fecha del balance no puede ser futura."),
      moneda: z.enum(IDS_MONEDA, "Elige la moneda."),
      cifras: cifrasSchema,
    })
    .safeParse(crudo);
  return d.success ? { ok: true, datos: d.data } : { ok: false, mensaje: d.error.issues[0].message };
}

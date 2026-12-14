import "server-only";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { almacenErpMemoria } from "./memoria";
import { almacenErpSupabase } from "./supabase";
import { almacenPropuestaPublicaMemoria, almacenPropuestasMemoria } from "./propuestas-memoria";
import { almacenPropuestaPublicaSupabase, almacenPropuestasSupabase } from "./propuestas-supabase";
import type { AlmacenErp, AlmacenPropuestaPublica, AlmacenPropuestas } from "../tipos";

export function almacenErp(): AlmacenErp {
  exigirConfiguracion();
  return modoDemo ? almacenErpMemoria : almacenErpSupabase;
}

export function almacenPropuestas(): AlmacenPropuestas {
  exigirConfiguracion();
  return modoDemo ? almacenPropuestasMemoria : almacenPropuestasSupabase;
}

/** Solo para el enlace público de la propuesta, después de verificar el token. */
export function almacenPropuestaPublica(): AlmacenPropuestaPublica {
  exigirConfiguracion();
  return modoDemo ? almacenPropuestaPublicaMemoria : almacenPropuestaPublicaSupabase;
}

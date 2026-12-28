import "server-only";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { almacenErpMemoria } from "./memoria";
import { almacenErpSupabase } from "./supabase";
import { almacenPropuestaPublicaMemoria, almacenPropuestasMemoria } from "./propuestas-memoria";
import { almacenPropuestaPublicaSupabase, almacenPropuestasSupabase } from "./propuestas-supabase";
import { almacenEncargosMemoria } from "./encargos-memoria";
import { almacenEncargosSupabase } from "./encargos-supabase";
import { almacenEquipoMemoria, almacenEquipoSupabase, type AlmacenEquipo } from "./equipo";
import { almacenSolicitudesMemoria, almacenSolicitudesSupabase, type AlmacenSolicitudes } from "./solicitudes";
import { almacenHerramientasMemoria, almacenHerramientasSupabase } from "./herramientas";
import type { AlmacenHerramientas } from "../herramientas";
import { almacenLiquidacionesMemoria } from "./liquidaciones-memoria";
import { almacenLiquidacionesSupabase } from "./liquidaciones-supabase";
import { almacenSupuestosMemoria, almacenSupuestosSupabase, type AlmacenSupuestos } from "./supuestos";
import { almacenMesaMemoria, almacenMesaSupabase, type AlmacenMesa } from "./mesa";
import type { AlmacenEncargos, AlmacenErp, AlmacenLiquidaciones, AlmacenPropuestaPublica, AlmacenPropuestas } from "../tipos";

export function almacenHerramientas(): AlmacenHerramientas {
  exigirConfiguracion();
  return modoDemo ? almacenHerramientasMemoria : almacenHerramientasSupabase;
}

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

export function almacenEncargos(): AlmacenEncargos {
  exigirConfiguracion();
  return modoDemo ? almacenEncargosMemoria : almacenEncargosSupabase;
}

export function almacenLiquidaciones(): AlmacenLiquidaciones {
  exigirConfiguracion();
  return modoDemo ? almacenLiquidacionesMemoria : almacenLiquidacionesSupabase;
}

export function almacenSupuestos(): AlmacenSupuestos {
  exigirConfiguracion();
  return modoDemo ? almacenSupuestosMemoria : almacenSupuestosSupabase;
}

/** Solo para /api/contacto (formulario público de la landing), después de validar el formulario. */
export function almacenSolicitudes(): AlmacenSolicitudes {
  exigirConfiguracion();
  return modoDemo ? almacenSolicitudesMemoria : almacenSolicitudesSupabase;
}

export function almacenEquipo(): AlmacenEquipo {
  exigirConfiguracion();
  return modoDemo ? almacenEquipoMemoria : almacenEquipoSupabase;
}

/** Mesa de trabajo de cada encargo: etapas, condiciones, requerimientos e historial. */
export function almacenMesa(): AlmacenMesa {
  exigirConfiguracion();
  return modoDemo ? almacenMesaMemoria : almacenMesaSupabase;
}

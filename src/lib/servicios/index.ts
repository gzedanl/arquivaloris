import "server-only";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { almacenServiciosMemoria } from "./memoria";
import { almacenServiciosSupabase } from "./supabase";
import type { AlmacenServicios } from "./tipos";

export function almacenServicios(): AlmacenServicios {
  exigirConfiguracion();
  return modoDemo ? almacenServiciosMemoria : almacenServiciosSupabase;
}

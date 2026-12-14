import "server-only";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { almacenErpMemoria } from "./memoria";
import { almacenErpSupabase } from "./supabase";
import type { AlmacenErp } from "../tipos";

export function almacenErp(): AlmacenErp {
  exigirConfiguracion();
  return modoDemo ? almacenErpMemoria : almacenErpSupabase;
}

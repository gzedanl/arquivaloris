import "server-only";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { almacenEspacioMemoria } from "./memoria";
import { almacenEspacioSupabase } from "./supabase";
import type { AlmacenEspacio } from "./tipos";

export function almacenEspacio(): AlmacenEspacio {
  exigirConfiguracion();
  return modoDemo ? almacenEspacioMemoria : almacenEspacioSupabase;
}

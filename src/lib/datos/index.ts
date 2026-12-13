import "server-only";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { almacenPanelMemoria, almacenPublicoMemoria } from "./memoria";
import { almacenPanelSupabase, almacenPublicoSupabase } from "./supabase";
import type { AlmacenPanel, AlmacenPublico } from "./tipos";

export function almacenPublico(): AlmacenPublico {
  exigirConfiguracion();
  return modoDemo ? almacenPublicoMemoria : almacenPublicoSupabase;
}

export function almacenPanel(): AlmacenPanel {
  exigirConfiguracion();
  return modoDemo ? almacenPanelMemoria : almacenPanelSupabase;
}

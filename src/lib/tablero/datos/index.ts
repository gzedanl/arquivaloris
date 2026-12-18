import "server-only";
import { cache } from "react";
import { exigirConfiguracion, modoDemo } from "@/lib/entorno";
import { analizar } from "../calculos/analisis";
import { almacenTableroMemoria } from "./memoria";
import { almacenTableroSupabase } from "./supabase";
import type { AlmacenTablero } from "./tipos";

export function almacenTablero(): AlmacenTablero {
  exigirConfiguracion();
  return modoDemo ? almacenTableroMemoria : almacenTableroSupabase;
}

/** Ficha, datos y análisis completos de una empresa, una sola vez por petición. */
export const cargarTablero = cache(async (empresaId: string) => {
  const a = almacenTablero();
  const ficha = await a.ficha(empresaId);
  if (!ficha) return null;
  const [datos, lb] = await Promise.all([a.datos(empresaId), a.lineaBase(empresaId)]);
  return { ficha, datos, analisis: analizar(datos, ficha.supuestos, lb.lineaBase, lb.metas, ficha.perfil), lineaBase: lb.lineaBase, metas: lb.metas };
});
export type TableroCargado = NonNullable<Awaited<ReturnType<typeof cargarTablero>>>;

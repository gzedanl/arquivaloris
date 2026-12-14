import "server-only";
import { notFound } from "next/navigation";
import { exigirAccesoTablero } from "@/lib/tablero/acceso";
import { cargarTablero } from "@/lib/tablero/datos";
import { finDeMes, nombreMes, sumarMeses } from "@/lib/tablero/fechas";

/** Acceso + tablero cargado (una vez por petición). Lleva a 404 si la empresa no es visible para quien navega. */
export async function obtenerTablero(params: Promise<{ empresa: string }>) {
  const { empresa } = await params;
  const acceso = await exigirAccesoTablero(empresa);
  const t = await cargarTablero(empresa);
  if (!t) notFound();
  return { acceso, ...t };
}

export const PERIODOS = [
  { id: "mes", nombre: "Mes en curso" },
  { id: "ultimo", nombre: "Último mes cerrado" },
  { id: "3m", nombre: "Últimos 3 meses" },
  { id: "6m", nombre: "Últimos 6 meses" },
  { id: "12m", nombre: "Últimos 12 meses" },
] as const;

/** Rango de fechas de un período, contado desde la fecha de corte. Por defecto, los 3 últimos meses cerrados. */
export function periodo(id: string | undefined, corte: string) {
  const mes = corte.slice(0, 7);
  const cerrado = corte >= finDeMes(mes) ? mes : sumarMeses(mes, -1);
  const p = PERIODOS.find((x) => x.id === id) ?? PERIODOS[2];
  const meses = p.id === "mes" ? 0 : p.id === "ultimo" ? 1 : Number(p.id.replace("m", ""));
  if (p.id === "mes") return { id: p.id, desde: `${mes}-01`, hasta: corte, nombre: `${nombreMes(mes)} (al ${Number(corte.slice(8))})` };
  const inicio = sumarMeses(cerrado, -(meses - 1));
  return {
    id: p.id,
    desde: `${inicio}-01`,
    hasta: finDeMes(cerrado),
    nombre: meses === 1 ? nombreMes(cerrado) : `${nombreMes(inicio)} a ${nombreMes(cerrado)}`,
  };
}

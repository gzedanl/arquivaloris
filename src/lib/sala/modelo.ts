import "server-only";
import leerExcel from "read-excel-file/node";

export interface Indicador {
  indicador: string;
  valor: string | number;
  unidad: string | null;
}

export interface ResumenModelo {
  hoja: string;
  indicadores: Indicador[];
}

const NOMBRES_HOJA = /^(resumen|indicadores|kpi|kpis)$/i;
const MAX_INDICADORES = 40;

/**
 * Lee el resumen de indicadores del Excel del modelo financiero.
 *
 * Convención: una hoja llamada "Resumen" (o "Indicadores"/"KPI") con tres columnas: indicador, valor y
 * unidad (opcional). La primera fila puede ser un encabezado. Se leen los valores calculados que guardó
 * Excel; las fórmulas no se ejecutan. Devuelve null si no encuentra la hoja.
 */
export async function leerResumenModelo(archivo: Buffer): Promise<ResumenModelo | null> {
  const hojas = await leerExcel(archivo);
  const hoja = hojas.find((h) => NOMBRES_HOJA.test(h.sheet.trim()));
  if (!hoja) return null;
  const indicadores: Indicador[] = [];
  for (const fila of hoja.data) {
    const [a, b, c] = fila;
    if (typeof a !== "string" || !a.trim()) continue;
    if (b === null || b === undefined || b === "") continue;
    if (/^indicador/i.test(a.trim())) continue; // encabezado
    const valor = typeof b === "number" ? b : b instanceof Date ? b.toISOString().slice(0, 10) : String(b).slice(0, 80);
    indicadores.push({
      indicador: a.trim().slice(0, 120),
      valor,
      unidad: typeof c === "string" && c.trim() ? c.trim().slice(0, 30) : null,
    });
    if (indicadores.length >= MAX_INDICADORES) break;
  }
  return { hoja: hoja.sheet, indicadores };
}

export function formatoIndicador(i: Indicador): string {
  const v =
    typeof i.valor === "number"
      ? new Intl.NumberFormat("es-CL", { maximumFractionDigits: Math.abs(i.valor) < 10 ? 2 : 0 }).format(
          i.unidad === "%" && Math.abs(i.valor) <= 1 ? i.valor * 100 : i.valor,
        )
      : i.valor;
  return i.unidad ? (i.unidad === "%" ? `${v}%` : `${v} ${i.unidad}`) : String(v);
}

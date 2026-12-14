/**
 * Conciliación de las ventas del ERP con el Registro de Ventas del SII. Las cifras que cuadran con
 * el SII son la evidencia que respalda la valorización.
 */
import type { DocumentoSii, LineaVenta } from "../tipos";

export interface ConciliacionMes {
  mes: string;
  ventasErp: number;
  ventasSii: number;
  diferencia: number;
  /** Diferencia ÷ ventas del SII. */
  pctDiferencia: number | null;
  documentosErp: number;
  documentosSii: number;
  /** Folios del SII que no están en el ERP, y al revés (máximo 20 de cada uno). */
  soloSii: string[];
  soloErp: string[];
  cuadra: boolean;
}

/** Tolerancia para considerar que un mes cuadra: 0,5% de diferencia. */
export const TOLERANCIA = 0.005;

const NOTA_CREDITO = 61;
const normalizarFolio = (f: string) => f.replace(/\D/g, "").replace(/^0+/, "") || f.trim();

export function conciliar(ventas: LineaVenta[], sii: DocumentoSii[]): ConciliacionMes[] {
  const libro = sii.filter((d) => d.libro === "ventas");
  if (libro.length === 0) return [];
  const meses = [...new Set(libro.map((d) => d.fecha.slice(0, 7)))].sort();
  return meses.map((mes) => {
    const erpMes = ventas.filter((l) => l.fecha.startsWith(mes));
    const siiMes = libro.filter((d) => d.fecha.startsWith(mes));
    const ventasErp = erpMes.reduce((a, l) => a + l.ventaNeta, 0);
    const ventasSii = siiMes.reduce((a, d) => a + (d.tipoDoc === NOTA_CREDITO ? -1 : 1) * (d.neto + d.exento), 0);
    const foliosErp = new Set(erpMes.map((l) => normalizarFolio(l.documento)));
    const foliosSii = new Set(siiMes.filter((d) => d.tipoDoc !== NOTA_CREDITO).map((d) => normalizarFolio(d.folio)));
    const diferencia = ventasErp - ventasSii;
    const pctDiferencia = ventasSii !== 0 ? diferencia / ventasSii : null;
    return {
      mes,
      ventasErp,
      ventasSii,
      diferencia,
      pctDiferencia,
      documentosErp: foliosErp.size,
      documentosSii: foliosSii.size,
      soloSii: [...foliosSii].filter((f) => !foliosErp.has(f)).slice(0, 20),
      soloErp: [...foliosErp].filter((f) => !foliosSii.has(f)).slice(0, 20),
      cuadra: pctDiferencia !== null && Math.abs(pctDiferencia) <= TOLERANCIA,
    };
  });
}

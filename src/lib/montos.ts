/**
 * Lee un monto escrito a la chilena: "1.234.567", "1234567", "12,5" o "-300". El punto solo separa miles: "12.5" no
 * se adivina, se rechaza. null si está vacío o no es un monto.
 */
export function leerMonto(s: string): number | null {
  const t = s.replace(/[\s$]/g, "").replace(/^[−–]/, "-");
  if (!/^-?(\d+|\d{1,3}(\.\d{3})+)(,\d+)?$/.test(t)) return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Math.abs(n) <= 1e15 ? n : null;
}

/** "1.234.567,5": hasta dos decimales. */
export const formatoMonto = (n: number) => n.toLocaleString("es-CL", { maximumFractionDigits: 2, useGrouping: true });

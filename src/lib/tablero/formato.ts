/** Formatos chilenos: punto de miles, coma decimal. */
const miles = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });

const signo = (n: number) => (Math.round(n) < 0 ? "-" : "");
export const pesos = (n: number) => `${signo(n)}$${miles.format(Math.abs(Math.round(n)))}`;
export const numero = (n: number) => miles.format(Math.round(n));
/** Millones con un decimal: "$12,3 M". */
export const millones = (n: number) =>
  Math.abs(n) >= 1_000_000
    ? `${signo(n)}$${(Math.abs(n) / 1_000_000).toFixed(1).replace(".", ",")} M`
    : `${signo(n / 1000)}$${miles.format(Math.abs(Math.round(n / 1000)))} mil`;
export const pct = (n: number | null, dec = 1) => (n === null || !Number.isFinite(n) ? "—" : `${(n * 100).toFixed(dec).replace(".", ",")}%`);
export const dias = (n: number | null) => (n === null || !Number.isFinite(n) ? "—" : `${Math.round(n)} días`);

/** Formato de cada indicador del programa. */
export function formatoIndicador(k: string, v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  if (k === "diasCalle" || k === "diasCalleMunicipal") return dias(v);
  if (k === "montoRecuperado") return millones(v);
  if (k === "ingresoPorMilVisitas") return pesos(v);
  return pct(v);
}

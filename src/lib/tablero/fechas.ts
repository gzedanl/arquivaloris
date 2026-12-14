/** Utilidades de fechas en texto ISO "AAAA-MM-DD", sin zonas horarias. */

const DIA = 86_400_000;

export const aFecha = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const aIso = (d: Date) => d.toISOString().slice(0, 10);

export function sumarDias(iso: string, dias: number): string {
  return aIso(new Date(aFecha(iso).getTime() + Math.round(dias) * DIA));
}

/** Días de a hasta b (b − a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((aFecha(b).getTime() - aFecha(a).getTime()) / DIA);
}

export const mesDe = (iso: string) => iso.slice(0, 7);

/** Último día del mes "AAAA-MM". */
export function finDeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return aIso(new Date(Date.UTC(a, m, 0)));
}

export function sumarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** Meses desde "desde" hasta "hasta", ambos incluidos ("AAAA-MM"). */
export function mesesEntre(desde: string, hasta: string): string[] {
  const r: string[] = [];
  for (let m = desde; m <= hasta; m = sumarMeses(m, 1)) r.push(m);
  return r;
}

/** Fecha del día "dia" del mes (si el mes es más corto, el último día). */
export function diaDelMes(mes: string, dia: number): string {
  const fin = finDeMes(mes);
  return Number(fin.slice(8)) < dia ? fin : `${mes}-${String(dia).padStart(2, "0")}`;
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
export const nombreMesCorto = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1].slice(0, 3)} ${mes.slice(2, 4)}`;
/** "14-12-2026" */
export const fechaCorta = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
/** "14 dic" */
export const diaMes = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1].slice(0, 3)}`;

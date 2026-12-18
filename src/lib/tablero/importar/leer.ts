/**
 * Lectura de planillas: CSV (coma, punto y coma o tabulación) y valores con formato chileno.
 * La lectura de Excel (.xlsx) ocurre en el navegador con read-excel-file y entrega las mismas filas.
 */

export type Celda = string | number | boolean | Date | null;
export type Tabla = Celda[][];

/** Detecta el separador mirando la primera línea. */
function separador(linea: string): string {
  const cuenta = (c: string) => linea.split(c).length - 1;
  const opciones = [";", ",", "\t", "|"];
  return opciones.reduce((a, b) => (cuenta(b) > cuenta(a) ? b : a), ";");
}

/** Parser CSV con comillas dobles (RFC 4180). */
export function leerCsv(texto: string): Tabla {
  const limpio = texto.replace(/^﻿/, "");
  // Las exportaciones de Google Analytics empiezan con líneas de comentario ("# ----"): no cuentan para el separador.
  const primera = limpio.split(/\r?\n/).find((l) => l.trim() !== "" && !l.startsWith("#")) ?? "";
  const sep = separador(primera);
  const filas: Tabla = [];
  let fila: Celda[] = [];
  let campo = "";
  let comillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const ch = limpio[i];
    if (comillas) {
      if (ch === '"') {
        if (limpio[i + 1] === '"') {
          campo += '"';
          i++;
        } else comillas = false;
      } else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) {
      fila.push(campo);
      campo = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && limpio[i + 1] === "\n") i++;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = "";
    } else campo += ch;
  }
  if (campo !== "" || fila.length) {
    fila.push(campo);
    filas.push(fila);
  }
  return filas.filter((f) => f.some((c) => String(c ?? "").trim() !== ""));
}

/** Convierte un texto con formato chileno o internacional en número: "1.234.567", "1.234,5", "$ -12.300", "(500)". */
export function aNumero(v: Celda): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean" || v instanceof Date) return null;
  let s = v.trim().replace(/[$\s]/g, "").replace(/CLP/i, "");
  if (!s) return null;
  let negativo = false;
  if (/^\(.*\)$/.test(s)) {
    negativo = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    negativo = !negativo;
    s = s.slice(1);
  }
  if (s.endsWith("-")) {
    negativo = !negativo;
    s = s.slice(0, -1);
  }
  const puntos = (s.match(/\./g) ?? []).length;
  const comas = (s.match(/,/g) ?? []).length;
  if (puntos && comas) {
    // El último separador es el decimal.
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (comas) {
    // "1,5" decimal; "1,234,567" miles.
    s = comas === 1 && !/^\d{1,3},\d{3}$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
  } else if (puntos) {
    // "1.234" o "1.234.567" son miles (formato chileno); "12.5" es decimal.
    s = puntos > 1 || /^\d{1,3}\.\d{3}$/.test(s) ? s.replace(/\./g, "") : s;
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negativo ? -n : n;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Convierte una fecha "dd-mm-aaaa", "dd/mm/aaaa", "aaaa-mm-dd", número de serie de Excel o Date en "AAAA-MM-DD". */
export function aFechaIso(v: Celda): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? null : `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  }
  if (typeof v === "number") {
    // AAAAMMDD como número (Google Analytics exportado a Excel).
    if (Number.isInteger(v) && v >= 19900101 && v <= 21001231) return aFechaIso(String(v));
    // Número de serie de Excel (días desde 1899-12-30).
    if (v < 20000 || v > 80000) return null;
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000);
    return d.toISOString().slice(0, 10);
  }
  if (typeof v !== "string") return null;
  const s = v.trim();
  // AAAAMMDD (Google Analytics).
  const g = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (g) return valida(Number(g[1]), Number(g[2]), Number(g[3]));
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return valida(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    const a = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return valida(a, Number(m[2]), Number(m[1]));
  }
  if (/^\d+(\.\d+)?$/.test(s)) return aFechaIso(Number(s));
  return null;
}

function valida(a: number, m: number, d: number): string | null {
  if (a < 1990 || a > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCMonth() !== m - 1) return null;
  return `${a}-${pad(m)}-${pad(d)}`;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_EN = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Mes "AAAA-MM" desde una fecha completa o un mes suelto: "2026-11", "11-2026", "nov-2026", "Noviembre 2026", "202611". */
export function aMes(v: Celda): string | null {
  const f = aFechaIso(v);
  if (f) return f.slice(0, 7);
  if (typeof v !== "string") return null;
  const s = normalizarEncabezado(v);
  const ok = (a: number, m: number) => (a >= 1990 && a <= 2100 && m >= 1 && m <= 12 ? `${a}-${String(m).padStart(2, "0")}` : null);
  let x: RegExpMatchArray | null = s.match(/^(\d{4}) (\d{1,2})$/) ?? s.match(/^(\d{4})(\d{2})$/);
  if (x) return ok(Number(x[1]), Number(x[2]));
  x = s.match(/^(\d{1,2}) (\d{4})$/);
  if (x) return ok(Number(x[2]), Number(x[1]));
  const y = s.match(/^([a-z]+) (?:de )?(\d{2,4})$/);
  if (y) {
    const k3 = y[1].slice(0, 3);
    const i = MESES.indexOf(k3) >= 0 ? MESES.indexOf(k3) : MESES_EN.indexOf(k3);
    const a = Number(y[2]) < 100 ? 2000 + Number(y[2]) : Number(y[2]);
    return i >= 0 ? ok(a, i + 1) : null;
  }
  return null;
}

export const aTexto = (v: Celda): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return aFechaIso(v) ?? "";
  return String(v).trim();
};

/** Normaliza un encabezado para compararlo: minúsculas, sin tildes ni signos. */
export const normalizarEncabezado = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const esComentario = (f: Celda[]) => typeof f[0] === "string" && f[0].trimStart().startsWith("#");

/**
 * Busca la fila de encabezados: la primera con al menos 3 celdas de texto no numérico. Las líneas de
 * comentario ("# …", como en Google Analytics) se saltan; si ninguna calza, la primera que no es comentario.
 */
export function filaEncabezado(tabla: Tabla): number {
  for (let i = 0; i < Math.min(tabla.length, 15); i++) {
    if (esComentario(tabla[i])) continue;
    const textos = tabla[i].filter((c) => typeof c === "string" && c.trim() !== "" && aNumero(c) === null);
    if (textos.length >= 3) return i;
  }
  const primera = tabla.findIndex((f) => !esComentario(f));
  return primera < 0 ? 0 : primera;
}

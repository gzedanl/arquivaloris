/**
 * Margen de contribución con costo de servir simple:
 *
 *   venta de lista − descuentos = venta neta
 *   venta neta − costo de la mercadería = margen bruto
 *   margen bruto − flete − costo financiero del plazo = margen de contribución
 *
 * - Flete: el costo mensual de cada ruta se reparte entre sus entregas (documentos) del mes;
 *   el de cada entrega, entre sus líneas según la venta neta. Rutas sin costo definido usan un
 *   costo por entrega.
 * - Costo financiero: venta con IVA × tasa mensual × días que el cliente tarda en pagar ÷ 30.
 */
import { finDeMes } from "../fechas";
import type { Supuestos } from "../supuestos";
import { NOMBRE_SOPORTE, NOMBRE_TIPO_CLIENTE, type LineaVenta, type Soporte, type TipoCliente } from "../tipos";
import type { ComportamientoPago } from "./cartera";

export const IVA = 0.19;

/** Cortes de la pestaña Margen. Cada perfil muestra los suyos (perfiles.ts). */
export const DIMENSIONES = ["cliente", "producto", "ruta", "vendedor", "soporte", "tipoCliente"] as const;
export type Dimension = (typeof DIMENSIONES)[number];
export const NOMBRE_DIMENSION: Record<Dimension, string> = {
  cliente: "Cliente",
  producto: "Producto",
  ruta: "Ruta",
  vendedor: "Vendedor",
  soporte: "Soporte",
  tipoCliente: "Tipo de cliente",
};

export interface LineaCosteada extends LineaVenta {
  flete: number;
  costoFinanciero: number;
}

/** Asigna flete y costo financiero a cada línea. */
export function costearLineas(
  lineas: LineaVenta[],
  supuestos: Supuestos["margen"],
  comportamiento: Map<string, ComportamientoPago>,
): LineaCosteada[] {
  const costoRuta = new Map(supuestos.fletes.map((f) => [f.ruta.trim().toLowerCase(), f.costoMensual]));
  // Entregas (documentos) por ruta y mes, y venta neta por documento.
  const entregasRutaMes = new Map<string, Set<string>>();
  const ventaDoc = new Map<string, number>();
  for (const l of lineas) {
    const k = `${(l.ruta ?? "").toLowerCase()}|${l.fecha.slice(0, 7)}`;
    const s = entregasRutaMes.get(k) ?? new Set<string>();
    s.add(l.documento);
    entregasRutaMes.set(k, s);
    ventaDoc.set(l.documento, (ventaDoc.get(l.documento) ?? 0) + Math.max(0, l.ventaNeta));
  }
  // En un mes incompleto (el de la fecha de corte) solo corre la parte transcurrida del costo mensual.
  const ultimoDia = new Map<string, number>();
  for (const l of lineas) {
    const m = l.fecha.slice(0, 7);
    ultimoDia.set(m, Math.max(ultimoDia.get(m) ?? 0, Number(l.fecha.slice(8, 10))));
  }
  const fraccionMes = (mes: string) => {
    const largo = Number(finDeMes(mes).slice(8, 10));
    const d = ultimoDia.get(mes) ?? largo;
    return d >= largo - 2 ? 1 : d / largo;
  };
  const general = comportamiento.get("*");
  return lineas.map((l) => {
    const ruta = (l.ruta ?? "").toLowerCase();
    const mensual = costoRuta.get(ruta);
    const entregas = entregasRutaMes.get(`${ruta}|${l.fecha.slice(0, 7)}`)?.size ?? 1;
    const fleteDoc = mensual !== undefined ? (mensual * fraccionMes(l.fecha.slice(0, 7))) / entregas : supuestos.fletePorEntrega;
    const totalDoc = ventaDoc.get(l.documento) ?? 0;
    const flete = totalDoc > 0 ? (fleteDoc * Math.max(0, l.ventaNeta)) / totalDoc : 0;
    const diasPago = comportamiento.get(l.clienteCodigo)?.diasPago ?? general?.diasPago ?? 30;
    const costoFinanciero = Math.max(0, l.ventaNeta) * (1 + IVA) * supuestos.tasaFinancieraMensual * (diasPago / 30);
    return { ...l, flete, costoFinanciero };
  });
}

export interface FilaMargen {
  clave: string;
  nombre: string;
  ventaLista: number;
  descuento: number;
  ventaNeta: number;
  costo: number;
  margenBruto: number;
  flete: number;
  costoFinanciero: number;
  /** Costo de servir: descuentos + flete + costo financiero. */
  costoServir: number;
  margenContribucion: number;
  /** Margen de contribución ÷ venta neta. */
  pctContribucion: number | null;
  entregas: number;
  /** Venta neta promedio por entrega. */
  ticket: number;
}

const claveDe = (l: LineaVenta, d: Dimension): [string, string] => {
  switch (d) {
    case "cliente":
      return [l.clienteCodigo, l.clienteNombre || l.clienteCodigo];
    case "producto":
      return [l.producto, l.producto];
    case "ruta":
      return [l.ruta ?? "(sin ruta)", l.ruta ?? "(sin ruta)"];
    case "vendedor":
      return [l.vendedor ?? "(sin vendedor)", l.vendedor ?? "(sin vendedor)"];
    case "soporte":
      return l.soporte ? [l.soporte, NOMBRE_SOPORTE[l.soporte as Soporte] ?? l.soporte] : ["(sin soporte)", "(sin soporte)"];
    case "tipoCliente":
      return l.tipoCliente
        ? [l.tipoCliente, NOMBRE_TIPO_CLIENTE[l.tipoCliente as TipoCliente] ?? l.tipoCliente]
        : ["(sin tipo)", "(sin tipo)"];
  }
};

function filaVacia(clave: string, nombre: string): FilaMargen & { _docs: Set<string> } {
  return {
    clave,
    nombre,
    ventaLista: 0,
    descuento: 0,
    ventaNeta: 0,
    costo: 0,
    margenBruto: 0,
    flete: 0,
    costoFinanciero: 0,
    costoServir: 0,
    margenContribucion: 0,
    pctContribucion: null,
    entregas: 0,
    ticket: 0,
    _docs: new Set(),
  };
}

function sumarLinea(f: FilaMargen & { _docs: Set<string> }, l: LineaCosteada) {
  f.ventaLista += l.ventaNeta + l.descuento;
  f.descuento += l.descuento;
  f.ventaNeta += l.ventaNeta;
  f.costo += l.costo;
  f.flete += l.flete;
  f.costoFinanciero += l.costoFinanciero;
  f._docs.add(l.documento);
}

function cerrar(f: FilaMargen & { _docs: Set<string> }): FilaMargen {
  const { _docs, ...r } = f;
  r.margenBruto = r.ventaNeta - r.costo;
  r.costoServir = r.descuento + r.flete + r.costoFinanciero;
  r.margenContribucion = r.margenBruto - r.flete - r.costoFinanciero;
  r.pctContribucion = r.ventaNeta > 0 ? r.margenContribucion / r.ventaNeta : null;
  r.entregas = _docs.size;
  r.ticket = r.entregas ? r.ventaNeta / r.entregas : 0;
  return r;
}

/** Margen agrupado por una dimensión, de mayor a menor venta neta. */
export function margenPor(lineas: LineaCosteada[], dimension: Dimension): FilaMargen[] {
  const grupos = new Map<string, FilaMargen & { _docs: Set<string> }>();
  for (const l of lineas) {
    const [clave, nombre] = claveDe(l, dimension);
    const f = grupos.get(clave) ?? filaVacia(clave, nombre);
    sumarLinea(f, l);
    grupos.set(clave, f);
  }
  return [...grupos.values()].map(cerrar).sort((a, b) => b.ventaNeta - a.ventaNeta);
}

export function margenTotal(lineas: LineaCosteada[]): FilaMargen {
  const f = filaVacia("total", "Total");
  for (const l of lineas) sumarLinea(f, l);
  return cerrar(f);
}

export const lineasEntre = <T extends { fecha: string }>(lineas: T[], desde: string, hasta: string) =>
  lineas.filter((l) => l.fecha >= desde && l.fecha <= hasta);

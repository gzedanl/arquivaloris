/**
 * Perfil medio: margen por línea de negocio.
 *
 *   ingresos netos − costos directos del soporte − costo financiero del plazo = contribución directa
 *   contribución directa − costos compartidos asignados = margen después de compartidos
 *
 * - Costos directos: los de la carga de costos con soporte (sueldos de la radio, transmisión del cable,
 *   arriendo de antenas, plataforma web…), más el costo que traiga la propia línea de venta, si trae.
 * - Costos compartidos (sin soporte): se reparten cada mes en proporción a los ingresos de cada soporte,
 *   o en fracciones fijas, según Supuestos.
 * - Por tipo de cliente, los costos de cada soporte se reparten según lo que cada tipo le compró a ese
 *   soporte ese mes. El costo financiero sí es propio de cada cliente: ahí pesa que el municipio pague tarde.
 * - No hay flete.
 */
import { soporteDeTexto } from "../clasificar";
import { normalizarEncabezado } from "../importar/leer";
import { mesesEntre } from "../fechas";
import type { SupuestosMedio } from "../supuestos";
import { NOMBRE_SOPORTE, NOMBRE_TIPO_CLIENTE, type CostoLinea, type Soporte, type TipoCliente } from "../tipos";
import type { LineaCosteada } from "./margen";

export const COMPARTIDO = "compartido";
export const SIN_SOPORTE = "(sin soporte)";
export const SIN_TIPO = "(sin tipo)";
/** Costos de un soporte que no tuvo ingresos ese mes: no se pueden asignar a un tipo de cliente. */
export const SIN_INGRESOS = "(sin ingresos)";

/** Soporte de un costo: el del archivo, o el del centro de costo; vacío o "compartido" = compartido. */
export function soporteDeCosto(c: Pick<CostoLinea, "soporte" | "centro">): Soporte | typeof COMPARTIDO {
  const t = normalizarEncabezado(c.soporte ?? "");
  if (!t || /^(compartid|general|administra|comun|corporativ)/.test(t)) {
    return (!t && soporteDeTexto(c.centro)) || COMPARTIDO;
  }
  return soporteDeTexto(c.soporte) ?? soporteDeTexto(c.centro) ?? "otro";
}

export interface FilaLinea {
  clave: string;
  nombre: string;
  ingresos: number;
  descuento: number;
  costosDirectos: number;
  costoFinanciero: number;
  contribucionDirecta: number;
  /** Contribución directa ÷ ingresos. */
  pctContribucion: number | null;
  compartidos: number;
  margenFinal: number;
  pctFinal: number | null;
  clientes: number;
}

interface Acum {
  ingresos: number;
  descuento: number;
  directos: number;
  costoFinanciero: number;
  compartidos: number;
  clientes: Set<string>;
}
const acumVacio = (): Acum => ({ ingresos: 0, descuento: 0, directos: 0, costoFinanciero: 0, compartidos: 0, clientes: new Set() });

function cerrar(clave: string, nombre: string, a: Acum): FilaLinea {
  const contribucionDirecta = a.ingresos - a.directos - a.costoFinanciero;
  const margenFinal = contribucionDirecta - a.compartidos;
  return {
    clave,
    nombre,
    ingresos: a.ingresos,
    descuento: a.descuento,
    costosDirectos: a.directos,
    costoFinanciero: a.costoFinanciero,
    contribucionDirecta,
    pctContribucion: a.ingresos > 0 ? contribucionDirecta / a.ingresos : null,
    compartidos: a.compartidos,
    margenFinal,
    pctFinal: a.ingresos > 0 ? margenFinal / a.ingresos : null,
    clientes: a.clientes.size,
  };
}

export const nombreSoporte = (k: string) => NOMBRE_SOPORTE[k as Soporte] ?? k;
export const nombreTipo = (k: string) => (k === SIN_INGRESOS ? "Costos de soportes sin ingresos" : (NOMBRE_TIPO_CLIENTE[k as TipoCliente] ?? k));

export interface MargenPorLinea {
  total: FilaLinea;
  porSoporte: FilaLinea[];
  porTipo: FilaLinea[];
  /** Soporte × tipo de cliente. */
  celdas: { soporte: string; tipo: string; fila: FilaLinea }[];
  /** Total de costos compartidos del período (antes de repartir). */
  compartidos: number;
  /** Meses del período con y sin costos cargados. Sin costos, la contribución queda sobrestimada. */
  mesesConCostos: string[];
  mesesSinCostos: string[];
}

/** Margen por soporte, por tipo de cliente y cruzado, para las líneas y los costos de un período. */
export function margenPorLinea(
  lineas: LineaCosteada[],
  costos: CostoLinea[],
  desde: string,
  hasta: string,
  regla: SupuestosMedio["compartidos"],
): MargenPorLinea {
  const celdas = new Map<string, Acum>();
  const celda = (s: string, t: string) => {
    const k = `${s}|${t}`;
    let a = celdas.get(k);
    if (!a) celdas.set(k, (a = acumVacio()));
    return a;
  };
  let compartidosTotal = 0;
  const mesesConCostos: string[] = [];
  const mesesSinCostos: string[] = [];

  for (const mes of mesesEntre(desde.slice(0, 7), hasta.slice(0, 7))) {
    const delMes = lineas.filter((l) => l.fecha.startsWith(mes) && l.fecha >= desde && l.fecha <= hasta);
    // 1. Ingresos y costo financiero por celda.
    const ingresosSoporte = new Map<string, number>();
    const ingresosCelda = new Map<string, number>();
    for (const l of delMes) {
      const s = l.soporte ?? SIN_SOPORTE;
      const t = l.tipoCliente ?? SIN_TIPO;
      const a = celda(s, t);
      a.ingresos += l.ventaNeta;
      a.descuento += l.descuento;
      a.costoFinanciero += l.costoFinanciero;
      a.directos += l.costo + l.flete;
      a.clientes.add(l.clienteCodigo);
      ingresosSoporte.set(s, (ingresosSoporte.get(s) ?? 0) + l.ventaNeta);
      ingresosCelda.set(`${s}|${t}`, (ingresosCelda.get(`${s}|${t}`) ?? 0) + l.ventaNeta);
    }
    // 2. Costos del mes: directos por soporte y compartidos.
    const costosMes = costos.filter((c) => c.fecha.startsWith(mes));
    (costosMes.length ? mesesConCostos : mesesSinCostos).push(mes);
    const directos = new Map<string, number>();
    let compartidos = 0;
    for (const c of costosMes) {
      const s = soporteDeCosto(c);
      if (s === COMPARTIDO) compartidos += c.monto;
      else directos.set(s, (directos.get(s) ?? 0) + c.monto);
    }
    compartidosTotal += compartidos;
    // 3. Reparto de compartidos entre soportes.
    const asignado = new Map<string, number>();
    if (compartidos !== 0) {
      if (regla.regla === "fijo" && regla.fijo.length > 0) {
        const suma = regla.fijo.reduce((a, f) => a + f.fraccion, 0) || 1;
        for (const f of regla.fijo) asignado.set(f.soporte, (asignado.get(f.soporte) ?? 0) + (compartidos * f.fraccion) / suma);
      } else {
        const positivos = [...ingresosSoporte].filter(([, v]) => v > 0);
        const total = positivos.reduce((a, [, v]) => a + v, 0);
        if (total > 0) for (const [s, v] of positivos) asignado.set(s, (compartidos * v) / total);
        else asignado.set(SIN_SOPORTE, compartidos);
      }
    }
    // 4. Costos de cada soporte a sus celdas, según los ingresos de cada tipo de cliente.
    for (const s of new Set([...directos.keys(), ...asignado.keys()])) {
      const d = directos.get(s) ?? 0;
      const k = asignado.get(s) ?? 0;
      const ing = ingresosSoporte.get(s) ?? 0;
      const tipos = [...ingresosCelda].filter(([key, v]) => key.startsWith(`${s}|`) && v > 0);
      if (ing <= 0 || tipos.length === 0) {
        const a = celda(s, SIN_INGRESOS);
        a.directos += d;
        a.compartidos += k;
        continue;
      }
      for (const [key, v] of tipos) {
        const a = celda(s, key.slice(s.length + 1));
        a.directos += (d * v) / ing;
        a.compartidos += (k * v) / ing;
      }
    }
  }

  const sumar = (filtro: (s: string, t: string) => boolean) => {
    const r = acumVacio();
    for (const [k, a] of celdas) {
      const [s, t] = k.split("|");
      if (!filtro(s, t)) continue;
      r.ingresos += a.ingresos;
      r.descuento += a.descuento;
      r.directos += a.directos;
      r.costoFinanciero += a.costoFinanciero;
      r.compartidos += a.compartidos;
      for (const c of a.clientes) r.clientes.add(c);
    }
    return r;
  };
  const claves = [...celdas.keys()].map((k) => k.split("|") as [string, string]);
  const soportes = [...new Set(claves.map(([s]) => s))];
  const tipos = [...new Set(claves.map(([, t]) => t))];
  const porIngresos = (a: FilaLinea, b: FilaLinea) => b.ingresos - a.ingresos;
  return {
    total: cerrar("total", "Total", sumar(() => true)),
    porSoporte: soportes.map((s) => cerrar(s, nombreSoporte(s), sumar((x) => x === s))).sort(porIngresos),
    porTipo: tipos.map((t) => cerrar(t, nombreTipo(t), sumar((_, y) => y === t))).sort(porIngresos),
    celdas: claves.map(([s, t]) => ({ soporte: s, tipo: t, fila: cerrar(`${s}|${t}`, `${nombreSoporte(s)} · ${nombreTipo(t)}`, celdas.get(`${s}|${t}`)!) })),
    compartidos: compartidosTotal,
    mesesConCostos,
    mesesSinCostos,
  };
}

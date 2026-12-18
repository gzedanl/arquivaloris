/**
 * Perfil medio: asigna a cada línea de venta su soporte (portal, radio, TV) y su tipo de cliente
 * (municipal, privado). Se aplica al leer los datos, no al cargarlos, así que cambiar una regla en
 * Supuestos recalcula todo el tablero sin volver a subir archivos.
 *
 * Orden: 1) lo que trae el archivo; 2) las reglas de Supuestos; 3) para el tipo de cliente, el RUT 69
 * y "privado" por defecto. Un contrato que cubre varios soportes se reparte en líneas, una por soporte.
 */
import { normalizarEncabezado } from "./importar/leer";
import type { SupuestosMedio } from "./supuestos";
import { SOPORTES, TIPOS_CLIENTE, type LineaVenta, type Soporte, type TipoCliente } from "./tipos";

const norm = (s: string | null | undefined) => normalizarEncabezado(s ?? "");

/** Palabras con que suele venir cada soporte en un archivo. */
const PALABRAS_SOPORTE: [Soporte, string[]][] = [
  ["tv_cable", ["tv", "television", "cable", "canal", "tv cable"]],
  ["radio", ["radio", "fm", "am", "radial", "emisora"]],
  ["portal", ["portal", "web", "digital", "online", "sitio", "internet", "diario digital"]],
  ["otro", ["otro", "otros", "evento", "eventos"]],
];

/** Convierte el texto de un archivo ("Radio FM", "Portal web", "tv_cable") en un soporte, o null si no se reconoce. */
export function soporteDeTexto(texto: string | null | undefined): Soporte | null {
  const t = norm(texto);
  if (!t) return null;
  if ((SOPORTES as readonly string[]).includes(t.replace(/ /g, "_"))) return t.replace(/ /g, "_") as Soporte;
  const palabras = t.split(" ");
  for (const [s, claves] of PALABRAS_SOPORTE) {
    if (claves.some((c) => (c.includes(" ") ? t.includes(c) : palabras.includes(c)))) return s;
  }
  return null;
}

/** Convierte el texto de un archivo ("Municipal", "Privado", "Empresa") en un tipo de cliente, o null. */
export function tipoClienteDeTexto(texto: string | null | undefined): TipoCliente | null {
  const t = norm(texto);
  if (!t) return null;
  if ((TIPOS_CLIENTE as readonly string[]).includes(t)) return t as TipoCliente;
  if (/\bmunicip/.test(t)) return "municipal";
  if (/\b(privad|empresa|comerc|agencia|anunciante)/.test(t)) return "privado";
  if (/\botro/.test(t)) return "otro";
  return null;
}

/** RUT chileno que empieza con 69 (rango de las municipalidades), con o sin puntos. */
const esRut69 = (s: string) => /^69[.]?\d{3}[.]?\d{3}-?[\dkK]$/.test(s.trim());

/** Tipo de un cliente por reglas: Supuestos, RUT 69 y, si nada calza, privado. */
export function tipoDeCliente(codigo: string, nombre: string, m: SupuestosMedio): TipoCliente {
  const c = norm(codigo);
  const n = norm(nombre);
  for (const r of m.reglasTipoCliente) {
    const t = norm(r.texto);
    if (t && (c.includes(t) || n.includes(t))) return r.tipo;
  }
  if (m.rut69Municipal && esRut69(codigo)) return "municipal";
  return "privado";
}

function soporteDeLinea(l: LineaVenta, m: SupuestosMedio): Soporte | null {
  const delArchivo = soporteDeTexto(l.soporte);
  if (delArchivo) return delArchivo;
  const p = norm(l.producto);
  for (const r of m.reglasSoporte) {
    const t = norm(r.texto);
    if (t && p.split(" ").some((w) => w.startsWith(t))) return r.soporte;
    if (t.includes(" ") && p.includes(t)) return r.soporte;
  }
  return null;
}

/** Reparte una línea entre soportes; la última parte se lleva el redondeo para que las sumas cuadren. */
function repartir(l: LineaVenta, partes: { soporte: Soporte; fraccion: number }[], tipo: TipoCliente): LineaVenta[] {
  const total = partes.reduce((a, p) => a + p.fraccion, 0) || 1;
  const resto = { ventaNeta: l.ventaNeta, costo: l.costo, descuento: l.descuento, cantidad: l.cantidad };
  return partes.map((p, i) => {
    const ultima = i === partes.length - 1;
    const f = p.fraccion / total;
    const parte = (k: keyof typeof resto, redondear: boolean) => {
      const v = ultima ? resto[k] : redondear ? Math.round(l[k] * f) : l[k] * f;
      resto[k] -= v;
      return v;
    };
    return {
      ...l,
      ventaNeta: parte("ventaNeta", true),
      costo: parte("costo", true),
      descuento: parte("descuento", true),
      cantidad: parte("cantidad", false),
      soporte: p.soporte,
      tipoCliente: tipo,
    };
  });
}

/**
 * Devuelve las líneas con `soporte` y `tipoCliente` normalizados (ids de SOPORTES y TIPOS_CLIENTE).
 * `soporte` queda en null si no hay forma de saberlo: se muestra como "(sin soporte)".
 */
export function clasificarVentas(lineas: LineaVenta[], m: SupuestosMedio): LineaVenta[] {
  const tipos = new Map<string, TipoCliente>();
  const tipoDe = (l: LineaVenta) => {
    const delArchivo = tipoClienteDeTexto(l.tipoCliente);
    if (delArchivo) return delArchivo;
    let t = tipos.get(l.clienteCodigo);
    if (!t) {
      t = tipoDeCliente(l.clienteCodigo, l.clienteNombre, m);
      tipos.set(l.clienteCodigo, t);
    }
    return t;
  };
  const salida: LineaVenta[] = [];
  for (const l of lineas) {
    const tipo = tipoDe(l);
    // Un contrato mixto se reparte solo si el archivo no dice de qué soporte es la línea.
    if (!soporteDeTexto(l.soporte)) {
      const p = norm(l.producto);
      const reparto = m.repartos.find((r) => norm(r.texto) && p.includes(norm(r.texto)));
      if (reparto) {
        salida.push(...repartir(l, reparto.partes, tipo));
        continue;
      }
    }
    salida.push({ ...l, soporte: soporteDeLinea(l, m), tipoCliente: tipo });
  }
  return salida;
}

/** Tipo de cada cliente según sus ventas ya clasificadas; los que no tienen ventas, por reglas. */
export function tiposPorCliente(
  lineas: LineaVenta[],
  clientes: { clienteCodigo: string; clienteNombre: string }[],
  m: SupuestosMedio,
): Map<string, TipoCliente> {
  const r = new Map<string, TipoCliente>();
  for (const l of lineas) if (l.tipoCliente && !r.has(l.clienteCodigo)) r.set(l.clienteCodigo, l.tipoCliente as TipoCliente);
  for (const c of clientes) if (!r.has(c.clienteCodigo)) r.set(c.clienteCodigo, tipoDeCliente(c.clienteCodigo, c.clienteNombre, m));
  return r;
}

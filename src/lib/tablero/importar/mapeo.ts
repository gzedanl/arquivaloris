/**
 * Campos que el tablero necesita de cada planilla, cómo se reconocen en los encabezados y cómo se
 * convierte cada fila. El mapeo que elige el usuario se guarda por empresa para la próxima carga.
 */
import { soporteDeTexto } from "../clasificar";
import type { Perfil } from "../perfiles";
import type { CostoLinea, DocumentoCobro, DocumentoPago, DocumentoSii, LineaVenta, MedicionAudiencia, Metrica, MovimientoBanco, Soporte, TipoCarga } from "../tipos";
import { aFechaIso, aMes, aNumero, aTexto, normalizarEncabezado, type Celda } from "./leer";

export interface Campo {
  id: string;
  nombre: string;
  obligatorio?: boolean;
  ayuda?: string;
  /** Encabezados habituales (normalizados). */
  sinonimos: string[];
  /** Campo que solo se ofrece en un perfil. */
  soloPerfil?: Perfil;
}

/** Campos de una carga que se ofrecen en un perfil. */
export const camposDe = (tipo: TipoCarga, perfil: Perfil = "distribuidora") => CAMPOS[tipo].filter((c) => !c.soloPerfil || c.soloPerfil === perfil);

export const CAMPOS: Record<TipoCarga, Campo[]> = {
  ventas: [
    { id: "fecha", nombre: "Fecha", obligatorio: true, sinonimos: ["fecha", "fecha emision", "fecha documento", "fecha docto", "fecha factura"] },
    { id: "documento", nombre: "N.º de documento", obligatorio: true, sinonimos: ["documento", "folio", "numero", "n documento", "nro documento", "factura", "numero documento", "nro"] },
    { id: "clienteCodigo", nombre: "Código o RUT del cliente", sinonimos: ["codigo cliente", "cod cliente", "rut cliente", "rut", "id cliente", "cliente codigo"] },
    { id: "clienteNombre", nombre: "Nombre del cliente", obligatorio: true, sinonimos: ["cliente", "nombre cliente", "razon social", "nombre"] },
    { id: "producto", nombre: "Producto", obligatorio: true, sinonimos: ["producto", "descripcion", "item", "articulo", "sku", "descripcion producto", "glosa"] },
    { id: "ruta", nombre: "Ruta o zona", sinonimos: ["ruta", "zona", "sector", "reparto", "comuna"] },
    { id: "vendedor", nombre: "Vendedor", sinonimos: ["vendedor", "ejecutivo", "vendedora", "preventa"] },
    { id: "cantidad", nombre: "Cantidad", sinonimos: ["cantidad", "cant", "unidades", "cajas", "qty"] },
    { id: "ventaNeta", nombre: "Venta neta (sin IVA, después de descuento)", obligatorio: true, sinonimos: ["venta neta", "neto", "total neto", "monto neto", "subtotal", "valor neto", "total linea"] },
    { id: "costo", nombre: "Costo total de la línea", obligatorio: true, ayuda: "Costo de la mercadería de esa línea (no unitario).", sinonimos: ["costo", "costo total", "costo venta", "costo de venta", "cmv"] },
    { id: "descuento", nombre: "Descuento ($)", sinonimos: ["descuento", "dcto", "descuento monto", "monto descuento"] },
    { id: "ventaLista", nombre: "Venta a precio de lista", ayuda: "Si no hay columna de descuento, se calcula como lista − neta.", sinonimos: ["venta lista", "precio lista total", "bruto", "total lista"] },
    // Perfil medio (opcionales; si faltan, se asignan con las reglas de Supuestos)
    { id: "soporte", soloPerfil: "medio", nombre: "Soporte (portal, radio, TV)", ayuda: "Medios de comunicación. Si falta, se asigna con las reglas de Supuestos.", sinonimos: ["soporte", "plataforma", "linea de negocio", "linea negocio", "unidad de negocio", "unidad negocio"] },
    { id: "tipoCliente", soloPerfil: "medio", nombre: "Tipo de cliente (municipal, privado)", ayuda: "Medios de comunicación. Si falta, se asigna por RUT y reglas de Supuestos.", sinonimos: ["tipo cliente", "tipo de cliente", "segmento", "categoria cliente", "clase cliente"] },
  ],
  cobros: [
    { id: "documento", nombre: "N.º de documento", obligatorio: true, sinonimos: ["documento", "folio", "numero", "factura", "nro documento", "n documento"] },
    { id: "clienteCodigo", nombre: "Código o RUT del cliente", sinonimos: ["codigo cliente", "rut cliente", "rut", "cod cliente"] },
    { id: "clienteNombre", nombre: "Nombre del cliente", obligatorio: true, sinonimos: ["cliente", "nombre cliente", "razon social", "nombre"] },
    { id: "emision", nombre: "Fecha de emisión", obligatorio: true, sinonimos: ["emision", "fecha emision", "fecha", "fecha documento"] },
    { id: "vencimiento", nombre: "Fecha de vencimiento", sinonimos: ["vencimiento", "fecha vencimiento", "vence"] },
    { id: "monto", nombre: "Monto total (con IVA)", obligatorio: true, sinonimos: ["monto", "total", "monto total", "valor"] },
    { id: "saldo", nombre: "Saldo pendiente", sinonimos: ["saldo", "saldo pendiente", "por cobrar", "deuda"] },
    { id: "fechaPago", nombre: "Fecha de pago", ayuda: "Vacía si no está pagado.", sinonimos: ["fecha pago", "pagado el", "fecha cancelacion", "fecha de pago"] },
  ],
  pagos: [
    { id: "documento", nombre: "N.º de documento", obligatorio: true, sinonimos: ["documento", "folio", "numero", "factura"] },
    { id: "proveedor", nombre: "Proveedor", obligatorio: true, sinonimos: ["proveedor", "razon social", "nombre proveedor", "nombre"] },
    { id: "emision", nombre: "Fecha de emisión", sinonimos: ["emision", "fecha emision", "fecha"] },
    { id: "vencimiento", nombre: "Fecha de vencimiento", obligatorio: true, sinonimos: ["vencimiento", "fecha vencimiento", "vence"] },
    { id: "saldo", nombre: "Saldo por pagar", obligatorio: true, sinonimos: ["saldo", "por pagar", "monto", "total", "saldo pendiente"] },
  ],
  banco: [
    { id: "fecha", nombre: "Fecha", obligatorio: true, sinonimos: ["fecha", "fecha movimiento", "fecha contable"] },
    { id: "descripcion", nombre: "Descripción", sinonimos: ["descripcion", "glosa", "detalle", "concepto", "movimiento"] },
    { id: "monto", nombre: "Monto (+ abono, − cargo)", ayuda: "Úsalo si la cartola trae una sola columna de monto.", sinonimos: ["monto", "importe"] },
    { id: "abono", nombre: "Abonos", sinonimos: ["abono", "abonos", "deposito", "depositos", "haber", "creditos"] },
    { id: "cargo", nombre: "Cargos", sinonimos: ["cargo", "cargos", "giro", "giros", "debe", "debitos"] },
    { id: "saldo", nombre: "Saldo", sinonimos: ["saldo", "saldo contable", "saldo disponible"] },
    { id: "cuenta", nombre: "Cuenta", sinonimos: ["cuenta", "n cuenta", "numero cuenta"] },
  ],
  sii_ventas: camposSii("cliente"),
  sii_compras: camposSii("proveedor"),
  costos: [
    { id: "fecha", nombre: "Mes", obligatorio: true, ayuda: "Fecha o mes del costo (\"2026-11\", \"nov-2026\").", sinonimos: ["mes", "periodo", "fecha", "fecha contable"] },
    { id: "soporte", nombre: "Soporte o línea", ayuda: "Portal, radio, TV… Vacío o \"compartido\" = costo compartido.", sinonimos: ["soporte", "linea de negocio", "linea negocio", "unidad de negocio", "linea", "area"] },
    { id: "centro", nombre: "Centro de costo", sinonimos: ["centro de costo", "centro costo", "centro de costos", "cc"] },
    { id: "concepto", nombre: "Concepto o cuenta", sinonimos: ["concepto", "cuenta", "glosa", "descripcion", "detalle", "item", "nombre cuenta"] },
    { id: "monto", nombre: "Monto (neto)", obligatorio: true, sinonimos: ["monto", "total", "valor", "costo", "gasto", "importe", "debe"] },
  ],
  audiencia: [
    { id: "fecha", nombre: "Fecha o mes", obligatorio: true, sinonimos: ["fecha", "date", "dia", "day", "mes", "month", "periodo"] },
    { id: "soporte", nombre: "Soporte", ayuda: "Si el archivo no lo trae, elige el soporte de todo el archivo.", sinonimos: ["soporte", "plataforma", "medio"] },
    { id: "fuente", nombre: "Fuente", sinonimos: ["fuente", "source", "estudio", "medicion"] },
    { id: "visitas", nombre: "Visitas (sesiones)", sinonimos: ["sesiones", "sessions", "visitas", "visits"] },
    { id: "usuarios", nombre: "Usuarios únicos", sinonimos: ["usuarios totales", "total users", "usuarios activos", "active users", "usuarios unicos", "usuarios", "users"] },
    { id: "paginas_vistas", nombre: "Páginas vistas", sinonimos: ["vistas", "views", "paginas vistas", "pageviews", "vistas de pagina", "pages views"] },
    { id: "oyentes", nombre: "Oyentes", sinonimos: ["oyentes", "oyentes promedio", "audiencia promedio", "alcance", "listeners"] },
    { id: "rating", nombre: "Rating", sinonimos: ["rating", "rating promedio", "rtg", "rating hogares"] },
    { id: "puntos_audiencia", nombre: "Puntos de audiencia (GRP)", sinonimos: ["puntos de audiencia", "puntos rating", "grp", "grps", "trp"] },
  ],
};

/** Columnas de métricas de la carga de audiencia (una fila por métrica con dato). */
export const CAMPOS_METRICA: Metrica[] = ["visitas", "usuarios", "paginas_vistas", "oyentes", "rating", "puntos_audiencia"];

function camposSii(contraparte: string): Campo[] {
  return [
    { id: "tipoDoc", nombre: "Tipo de documento", sinonimos: ["tipo doc", "tipo documento", "tipo dte"] },
    { id: "folio", nombre: "Folio", obligatorio: true, sinonimos: ["folio"] },
    { id: "rut", nombre: `RUT del ${contraparte}`, sinonimos: [`rut ${contraparte}`, "rut", "rut contraparte"] },
    { id: "razonSocial", nombre: "Razón social", sinonimos: ["razon social", "nombre"] },
    { id: "fecha", nombre: "Fecha del documento", obligatorio: true, sinonimos: ["fecha docto", "fecha documento", "fecha emision", "fecha"] },
    { id: "exento", nombre: "Monto exento", sinonimos: ["monto exento", "exento"] },
    { id: "neto", nombre: "Monto neto", obligatorio: true, sinonimos: ["monto neto", "neto"] },
    { id: "iva", nombre: "Monto IVA", sinonimos: ["monto iva", "iva", "monto iva recuperable"] },
    { id: "total", nombre: "Monto total", sinonimos: ["monto total", "total"] },
  ];
}

/** Mapeo: id del campo → índice de la columna (o null). */
export type Mapeo = Record<string, number | null>;

/** Propone un mapeo comparando encabezados con los sinónimos (coincidencia exacta primero). */
export function proponerMapeo(tipo: TipoCarga, encabezados: string[], guardado?: Record<string, string>, perfil: Perfil = "distribuidora"): Mapeo {
  const campos = camposDe(tipo, perfil);
  const norm = encabezados.map((e) => normalizarEncabezado(e));
  const usados = new Set<number>();
  const mapeo: Mapeo = {};
  // 1. El mapeo guardado de la carga anterior (por nombre de encabezado).
  for (const campo of campos) {
    const previo = guardado?.[campo.id];
    const i = previo ? norm.indexOf(normalizarEncabezado(previo)) : -1;
    mapeo[campo.id] = i >= 0 ? i : null;
    if (i >= 0) usados.add(i);
  }
  // 2. Coincidencia exacta y luego parcial con los sinónimos.
  for (const exacta of [true, false]) {
    for (const campo of campos) {
      if (mapeo[campo.id] !== null) continue;
      for (const s of campo.sinonimos) {
        const i = norm.findIndex((h, k) => !usados.has(k) && (exacta ? h === s : h.includes(s)));
        if (i >= 0) {
          mapeo[campo.id] = i;
          usados.add(i);
          break;
        }
      }
    }
  }
  return mapeo;
}

/** Mapeo por nombre de encabezado, para guardarlo y reusarlo en la próxima carga. */
export const mapeoPorNombre = (mapeo: Mapeo, encabezados: string[]) =>
  Object.fromEntries(Object.entries(mapeo).flatMap(([k, i]) => (i === null ? [] : [[k, encabezados[i]]])));

export function camposFaltantes(tipo: TipoCarga, mapeo: Mapeo, opciones: OpcionesConversion = {}): Campo[] {
  const faltan = CAMPOS[tipo].filter(
    // Un medio no tiene costo de mercadería por línea: en ese perfil el costo es opcional.
    (c) => c.obligatorio && mapeo[c.id] === null && !(tipo === "ventas" && c.id === "costo" && opciones.perfil === "medio"),
  );
  // La audiencia necesita al menos una métrica, y el soporte en una columna o elegido para todo el archivo.
  if (tipo === "audiencia") {
    if (CAMPOS_METRICA.every((m) => mapeo[m] === null || mapeo[m] === undefined)) {
      faltan.push({ id: "metrica", nombre: "Al menos una métrica (visitas, oyentes, rating…)", sinonimos: [] });
    }
    if ((mapeo.soporte === null || mapeo.soporte === undefined) && !opciones.soporteFijo) {
      faltan.push({ id: "soporte", nombre: "Soporte (columna o elegido para todo el archivo)", sinonimos: [] });
    }
  }
  // En la cartola basta con "monto" o con "abono"/"cargo".
  if (tipo === "banco" && mapeo.monto === null && mapeo.abono === null && mapeo.cargo === null) {
    faltan.push(CAMPOS.banco.find((c) => c.id === "monto")!);
  }
  // El cliente se identifica por código o por nombre.
  return faltan.filter((c) => !(c.id === "clienteNombre" && mapeo.clienteCodigo !== null && mapeo.clienteCodigo !== undefined));
}

export type FilaConvertida =
  | { tipo: "costos"; fila: CostoLinea }
  | { tipo: "audiencia"; fila: MedicionAudiencia }
  | { tipo: "ventas"; fila: LineaVenta }
  | { tipo: "cobros"; fila: DocumentoCobro }
  | { tipo: "pagos"; fila: DocumentoPago }
  | { tipo: "banco"; fila: MovimientoBanco }
  | { tipo: "sii_ventas" | "sii_compras"; fila: DocumentoSii };

export interface ResultadoConversion<T> {
  filas: T[];
  errores: { fila: number; mensaje: string }[];
}

const NOTA_CREDITO = 61;

export interface OpcionesConversion {
  perfil?: Perfil;
  /** Audiencia: soporte de todo el archivo cuando no trae columna de soporte. */
  soporteFijo?: Soporte | null;
}

/** Convierte las filas de datos según el mapeo. "inicio" es el número de la primera fila (para los mensajes). */
export function convertir(tipo: TipoCarga, datos: Celda[][], mapeo: Mapeo, inicio = 2, opciones: OpcionesConversion = {}): ResultadoConversion<FilaConvertida["fila"]> {
  const filas: FilaConvertida["fila"][] = [];
  const errores: { fila: number; mensaje: string }[] = [];
  const v = (f: Celda[], id: string) => (mapeo[id] === null || mapeo[id] === undefined ? null : (f[mapeo[id]!] ?? null));
  const num = (f: Celda[], id: string) => aNumero(v(f, id));
  const fecha = (f: Celda[], id: string) => aFechaIso(v(f, id));
  const txt = (f: Celda[], id: string) => aTexto(v(f, id));

  datos.forEach((f, k) => {
    const n = inicio + k;
    const error = (m: string) => errores.push({ fila: n, mensaje: m });
    if (f.every((c) => aTexto(c) === "")) return;
    switch (tipo) {
      case "ventas": {
        const fe = fecha(f, "fecha");
        const neta = num(f, "ventaNeta");
        const costo = num(f, "costo");
        const doc = txt(f, "documento");
        const cod = txt(f, "clienteCodigo");
        const nom = txt(f, "clienteNombre");
        if (!fe) return error("fecha no válida");
        if (!doc) return error("falta el número de documento");
        if (!cod && !nom) return error("falta el cliente");
        if (neta === null) return error("venta neta no válida");
        // En un medio el costo de la línea es opcional: vacío cuenta como cero.
        if (costo === null && !(opciones.perfil === "medio" && aTexto(v(f, "costo")) === "")) return error("costo no válido");
        const lista = num(f, "ventaLista");
        const desc = num(f, "descuento") ?? (lista !== null ? Math.max(0, lista - neta) : 0);
        filas.push({
          fecha: fe,
          documento: doc,
          clienteCodigo: cod || nom,
          clienteNombre: nom || cod,
          producto: txt(f, "producto") || "(sin producto)",
          ruta: txt(f, "ruta") || null,
          vendedor: txt(f, "vendedor") || null,
          cantidad: num(f, "cantidad") ?? 0,
          ventaNeta: Math.round(neta),
          costo: Math.round(Math.abs(costo ?? 0)),
          descuento: Math.round(Math.abs(desc)),
          // Solo si el archivo los trae: así las filas de una distribuidora quedan como siempre.
          ...(txt(f, "soporte") ? { soporte: txt(f, "soporte").slice(0, 80) } : {}),
          ...(txt(f, "tipoCliente") ? { tipoCliente: txt(f, "tipoCliente").slice(0, 80) } : {}),
        } satisfies LineaVenta);
        return;
      }
      case "cobros": {
        const em = fecha(f, "emision");
        const monto = num(f, "monto");
        const doc = txt(f, "documento");
        const cod = txt(f, "clienteCodigo");
        const nom = txt(f, "clienteNombre");
        if (!em) return error("fecha de emisión no válida");
        if (!doc) return error("falta el número de documento");
        if (!cod && !nom) return error("falta el cliente");
        if (monto === null) return error("monto no válido");
        const pago = fecha(f, "fechaPago");
        const saldoLeido = num(f, "saldo");
        const saldo = saldoLeido ?? (pago ? 0 : monto);
        filas.push({
          documento: doc,
          clienteCodigo: cod || nom,
          clienteNombre: nom || cod,
          emision: em,
          vencimiento: fecha(f, "vencimiento") ?? em,
          monto: Math.round(monto),
          saldo: Math.round(Math.max(0, saldo)),
          // Si el saldo es cero y no hay fecha de pago, no se sabe cuándo pagó: no cuenta para el comportamiento.
          fechaPago: saldo <= 0 ? pago : null,
        } satisfies DocumentoCobro);
        return;
      }
      case "pagos": {
        const ve = fecha(f, "vencimiento");
        const saldo = num(f, "saldo");
        const doc = txt(f, "documento");
        if (!ve) return error("fecha de vencimiento no válida");
        if (!doc) return error("falta el número de documento");
        if (saldo === null) return error("saldo no válido");
        filas.push({ documento: doc, proveedor: txt(f, "proveedor") || "(sin nombre)", emision: fecha(f, "emision"), vencimiento: ve, saldo: Math.round(saldo) } satisfies DocumentoPago);
        return;
      }
      case "banco": {
        const fe = fecha(f, "fecha");
        if (!fe) return error("fecha no válida");
        let monto = num(f, "monto");
        if (monto === null) {
          const ab = num(f, "abono");
          const ca = num(f, "cargo");
          if (ab === null && ca === null) return error("sin monto, abono ni cargo");
          monto = (ab ?? 0) - Math.abs(ca ?? 0);
        }
        filas.push({ fecha: fe, descripcion: txt(f, "descripcion"), monto: Math.round(monto), saldo: num(f, "saldo"), cuenta: txt(f, "cuenta") || null } satisfies MovimientoBanco);
        return;
      }
      case "costos": {
        const mes = aMes(v(f, "fecha"));
        const monto = num(f, "monto");
        if (!mes) return error("mes no válido");
        if (monto === null) return error("monto no válido");
        if (monto === 0) return;
        filas.push({
          fecha: `${mes}-01`,
          soporte: txt(f, "soporte").slice(0, 80) || null,
          concepto: txt(f, "concepto").slice(0, 200) || "(sin concepto)",
          monto: Math.round(monto),
          centro: txt(f, "centro").slice(0, 80) || null,
        } satisfies CostoLinea);
        return;
      }
      case "audiencia": {
        const crudo = v(f, "fecha");
        const fe = aFechaIso(crudo) ?? (aMes(crudo) ? `${aMes(crudo)}-01` : null);
        if (!fe) return error("fecha no válida");
        const textoSoporte = txt(f, "soporte");
        const soporte = textoSoporte ? soporteDeTexto(textoSoporte) : (opciones.soporteFijo ?? null);
        if (!soporte) return error(textoSoporte ? `soporte no reconocido: "${textoSoporte}"` : "falta el soporte");
        let alguna = false;
        for (const metrica of CAMPOS_METRICA) {
          const valor = num(f, metrica);
          if (valor === null) continue;
          if (valor < 0) return error(`${metrica} negativo`);
          alguna = true;
          filas.push({ fecha: fe, soporte, metrica, valor, fuente: txt(f, "fuente").slice(0, 120) || null } satisfies MedicionAudiencia);
        }
        if (!alguna) return error("sin valores de audiencia");
        return;
      }
      case "sii_ventas":
      case "sii_compras": {
        const fe = fecha(f, "fecha");
        const folio = txt(f, "folio");
        const neto = num(f, "neto");
        if (!fe) return error("fecha no válida");
        if (!folio) return error("falta el folio");
        if (neto === null) return error("monto neto no válido");
        const tipoDoc = num(f, "tipoDoc") ?? 33;
        const exento = num(f, "exento") ?? 0;
        const iva = num(f, "iva") ?? 0;
        // El SII informa las notas de crédito con montos positivos; el signo lo da el tipo 61.
        const abs = (x: number) => (tipoDoc === NOTA_CREDITO ? Math.abs(x) : x);
        filas.push({
          libro: tipo === "sii_ventas" ? "ventas" : "compras",
          tipoDoc,
          folio,
          rut: txt(f, "rut"),
          razonSocial: txt(f, "razonSocial"),
          fecha: fe,
          exento: Math.round(abs(exento)),
          neto: Math.round(abs(neto)),
          iva: Math.round(abs(iva)),
          total: Math.round(abs(num(f, "total") ?? neto + exento + iva)),
        } satisfies DocumentoSii);
        return;
      }
    }
  });
  return { filas, errores };
}

/** Rango de fechas de las filas convertidas. */
export function rangoFechas(tipo: TipoCarga, filas: FilaConvertida["fila"][]): { desde: string | null; hasta: string | null } {
  const fechas = filas
    .map((f) => {
      if (tipo === "cobros") return (f as DocumentoCobro).emision;
      if (tipo === "pagos") return (f as DocumentoPago).vencimiento;
      return (f as { fecha: string }).fecha;
    })
    .sort();
  return { desde: fechas[0] ?? null, hasta: fechas[fechas.length - 1] ?? null };
}

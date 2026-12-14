/**
 * Tipos del Tablero de Margen y Caja (App 2).
 * Las fechas van como texto ISO "AAAA-MM-DD" y los montos en pesos (CLP), sin decimales.
 */

/** Una línea de venta del ERP (detalle de factura o guía). Montos netos, sin IVA. */
export interface LineaVenta {
  fecha: string;
  documento: string;
  clienteCodigo: string;
  clienteNombre: string;
  producto: string;
  ruta: string | null;
  vendedor: string | null;
  cantidad: number;
  /** Venta neta después de descuentos. */
  ventaNeta: number;
  /** Costo de la mercadería vendida. */
  costo: number;
  /** Descuento otorgado sobre el precio de lista. */
  descuento: number;
}

/** Documento por cobrar (abierto o ya pagado). Montos con IVA. */
export interface DocumentoCobro {
  documento: string;
  clienteCodigo: string;
  clienteNombre: string;
  emision: string;
  vencimiento: string;
  monto: number;
  /** Saldo pendiente hoy. 0 si está pagado. */
  saldo: number;
  /** Fecha en que se pagó por completo, si se pagó. */
  fechaPago: string | null;
}

/** Documento por pagar a proveedores. */
export interface DocumentoPago {
  documento: string;
  proveedor: string;
  emision: string | null;
  vencimiento: string;
  saldo: number;
}

/** Movimiento de la cartola bancaria. Monto positivo = abono, negativo = cargo. */
export interface MovimientoBanco {
  fecha: string;
  descripcion: string;
  monto: number;
  saldo: number | null;
  cuenta: string | null;
}

/** Documento del Registro de Compras y Ventas del SII. */
export interface DocumentoSii {
  libro: "ventas" | "compras";
  tipoDoc: number;
  folio: string;
  rut: string;
  razonSocial: string;
  fecha: string;
  exento: number;
  neto: number;
  iva: number;
  total: number;
}

export interface Compromiso {
  id: string;
  clienteCodigo: string;
  clienteNombre: string;
  monto: number;
  fecha: string;
  nota: string | null;
  /** null = pendiente; true = cumplido; false = incumplido. */
  cumplido: boolean | null;
  autor: string | null;
  createdAt: string;
}

export interface DatosTablero {
  ventas: LineaVenta[];
  cobros: DocumentoCobro[];
  pagos: DocumentoPago[];
  banco: MovimientoBanco[];
  sii: DocumentoSii[];
  compromisos: Compromiso[];
}

export const TIPOS_CARGA = ["ventas", "cobros", "pagos", "banco", "sii_ventas", "sii_compras"] as const;
export type TipoCarga = (typeof TIPOS_CARGA)[number];

export const NOMBRE_CARGA: Record<TipoCarga, string> = {
  ventas: "Ventas del ERP (detalle)",
  cobros: "Cuentas por cobrar del ERP",
  pagos: "Cuentas por pagar del ERP",
  banco: "Cartola bancaria",
  sii_ventas: "SII · Registro de ventas",
  sii_compras: "SII · Registro de compras",
};

export interface Carga {
  id: string;
  tipo: TipoCarga;
  archivo: string;
  filas: number;
  desde: string | null;
  hasta: string | null;
  estado: "pendiente" | "confirmada";
  autor: string | null;
  createdAt: string;
}

/** Los cuatro indicadores del programa Margen y Caja. */
export interface Indicadores {
  /** Días de calle (DSO). Menos es mejor. */
  diasCalle: number | null;
  /** Cartera vencida a más de 30 días, como % del saldo total. Menos es mejor. */
  carteraVencida30: number | null;
  /** Monto recuperado en el mes: pagos de documentos con más de 30 días de atraso. Más es mejor. */
  montoRecuperado: number | null;
  /** Margen de contribución después del costo de servir, % de la venta neta. Más es mejor. */
  margenContribucion: number | null;
}

export interface LineaBase {
  /** Mes de la foto, "AAAA-MM". */
  periodo: string;
  indicadores: Indicadores;
  fijadaAt: string;
  fijadaPor: string | null;
}

export type Metas = Partial<Indicadores>;

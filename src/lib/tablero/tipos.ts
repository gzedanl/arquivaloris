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
  /** Perfil medio: soporte (portal, radio, TV) tal como viene en el archivo, si viene. */
  soporte?: string | null;
  /** Perfil medio: tipo de cliente (municipal, privado) tal como viene en el archivo, si viene. */
  tipoCliente?: string | null;
}

/** Soportes de un medio de comunicación. */
export const SOPORTES = ["portal", "radio", "tv_cable", "otro"] as const;
export type Soporte = (typeof SOPORTES)[number];
export const NOMBRE_SOPORTE: Record<Soporte, string> = { portal: "Portal web", radio: "Radio", tv_cable: "TV por cable", otro: "Otros" };

/** Tipos de cliente de un medio de comunicación. */
export const TIPOS_CLIENTE = ["municipal", "privado", "otro"] as const;
export type TipoCliente = (typeof TIPOS_CLIENTE)[number];
export const NOMBRE_TIPO_CLIENTE: Record<TipoCliente, string> = { municipal: "Contratos municipales", privado: "Anunciantes privados", otro: "Otros clientes" };

/** Costo de un mes, de un soporte o compartido (perfil medio). Monto neto, sin IVA. */
export interface CostoLinea {
  /** Primer día del mes, "AAAA-MM-01". */
  fecha: string;
  /** Soporte tal como viene en el archivo; null o vacío = costo compartido. */
  soporte: string | null;
  concepto: string;
  monto: number;
  centro: string | null;
}

export const METRICAS = ["visitas", "usuarios", "paginas_vistas", "oyentes", "rating", "puntos_audiencia"] as const;
export type Metrica = (typeof METRICAS)[number];

/** Medición de audiencia de un soporte (perfil medio). */
export interface MedicionAudiencia {
  /** Fecha de la medición (día) o primer día del mes si el dato es mensual. */
  fecha: string;
  soporte: Soporte;
  metrica: Metrica;
  valor: number;
  fuente: string | null;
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
  /** Perfil medio: costos por mes y soporte. */
  costos: CostoLinea[];
  /** Perfil medio: mediciones de audiencia. */
  audiencia: MedicionAudiencia[];
}

export const TIPOS_CARGA = ["ventas", "cobros", "pagos", "banco", "sii_ventas", "sii_compras", "costos", "audiencia"] as const;
export type TipoCarga = (typeof TIPOS_CARGA)[number];

export const NOMBRE_CARGA: Record<TipoCarga, string> = {
  ventas: "Ventas del ERP (detalle)",
  cobros: "Cuentas por cobrar del ERP",
  pagos: "Cuentas por pagar del ERP",
  banco: "Cartola bancaria",
  sii_ventas: "SII · Registro de ventas",
  sii_compras: "SII · Registro de compras",
  costos: "Costos por línea de negocio",
  audiencia: "Audiencia",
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

/** Indicadores del programa. Cada perfil muestra cuatro (ver perfiles.ts). */
export interface Indicadores {
  /** Días de calle (DSO). Menos es mejor. */
  diasCalle: number | null;
  /** Cartera vencida a más de 30 días, como % del saldo total. Menos es mejor. */
  carteraVencida30: number | null;
  /** Monto recuperado en el mes: pagos de documentos con más de 30 días de atraso. Más es mejor. */
  montoRecuperado: number | null;
  /** Margen de contribución después del costo de servir, % de la venta neta. Más es mejor. */
  margenContribucion: number | null;
  /** Perfil medio: días de calle de los contratos municipales. Menos es mejor. */
  diasCalleMunicipal?: number | null;
  /** Perfil medio: ingresos del portal por cada mil visitas. Más es mejor. */
  ingresoPorMilVisitas?: number | null;
}

export interface LineaBase {
  /** Mes de la foto, "AAAA-MM". */
  periodo: string;
  indicadores: Indicadores;
  fijadaAt: string;
  fijadaPor: string | null;
}

export type Metas = Partial<Indicadores>;

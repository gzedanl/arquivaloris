/**
 * Perfiles del tablero. El perfil por defecto es el de distribuidora (el tablero de siempre); el perfil
 * medio adapta las pestañas, los indicadores, las cargas y los textos a un medio de comunicación.
 * Se guarda en tmc_tableros.perfil y solo lo cambia el equipo de la consultora.
 */
import type { Dimension } from "./calculos/margen";
import type { Indicadores, TipoCarga } from "./tipos";

export const PERFILES = ["distribuidora", "medio"] as const;
export type Perfil = (typeof PERFILES)[number];
export const PERFIL_POR_DEFECTO: Perfil = "distribuidora";

export const esPerfil = (v: unknown): v is Perfil => (PERFILES as readonly unknown[]).includes(v);
export const perfilDe = (v: unknown): Perfil => (esPerfil(v) ? v : PERFIL_POR_DEFECTO);

export interface Pestana {
  ruta: string;
  nombre: string;
  para: string;
}

export interface ConfigPerfil {
  nombre: string;
  /** Nombre del producto, en la cabecera del informe. */
  producto: string;
  /** Texto que acompaña a los datos de ejemplo. */
  ejemplo: string;
  pestanas: Pestana[];
  /** Dimensiones de la pestaña Margen, la primera es la que se abre. */
  dimensiones: Dimension[];
  cargas: TipoCarga[];
  /** Los cuatro indicadores del programa, en orden. */
  indicadores: (keyof Indicadores)[];
  /** Qué subir primero cuando no hay datos. */
  sinDatos: string;
}

const COMUNES_INICIO: Pestana[] = [{ ruta: "", nombre: "Resumen", para: "Gerencia" }];
const COMUNES_FIN: Pestana[] = [
  { ruta: "/linea-base", nombre: "Línea base y metas", para: "Programa" },
  { ruta: "/datos", nombre: "Datos", para: "Cargas y SII" },
];

export const CONFIG_PERFIL: Record<Perfil, ConfigPerfil> = {
  distribuidora: {
    nombre: "Distribuidora",
    producto: "Tablero de Margen y Caja",
    ejemplo: "datos de ejemplo de una distribuidora ficticia",
    pestanas: [
      ...COMUNES_INICIO,
      { ruta: "/margen", nombre: "Margen", para: "Comercial" },
      { ruta: "/cartera", nombre: "Cartera", para: "Cobranza" },
      { ruta: "/caja", nombre: "Caja 13 semanas", para: "Gerencia" },
      ...COMUNES_FIN,
      { ruta: "/supuestos", nombre: "Supuestos", para: "Costos y alertas" },
    ],
    dimensiones: ["cliente", "producto", "ruta", "vendedor"],
    cargas: ["ventas", "cobros", "pagos", "banco", "sii_ventas", "sii_compras"],
    indicadores: ["diasCalle", "carteraVencida30", "montoRecuperado", "margenContribucion"],
    sinDatos: "sube las ventas del ERP, las cuentas por cobrar, la cartola y el registro de compras y ventas del SII",
  },
  medio: {
    nombre: "Medio de comunicación",
    producto: "Tablero de margen y audiencia",
    ejemplo: "datos de ejemplo de un medio ficticio",
    pestanas: [
      ...COMUNES_INICIO,
      { ruta: "/margen", nombre: "Margen por línea", para: "Comercial" },
      { ruta: "/audiencia", nombre: "Audiencia", para: "Contenidos" },
      { ruta: "/cartera", nombre: "Cartera", para: "Cobranza" },
      { ruta: "/caja", nombre: "Caja 13 semanas", para: "Gerencia" },
      ...COMUNES_FIN,
      { ruta: "/supuestos", nombre: "Supuestos", para: "Líneas y costos" },
    ],
    dimensiones: ["soporte", "tipoCliente", "cliente", "producto", "vendedor"],
    cargas: ["ventas", "costos", "audiencia", "cobros", "pagos", "banco", "sii_ventas", "sii_compras"],
    indicadores: ["diasCalleMunicipal", "carteraVencida30", "margenContribucion", "ingresoPorMilVisitas"],
    sinDatos: "sube las ventas, los costos por línea, la audiencia, las cuentas por cobrar y la cartola",
  },
};

export const configPerfil = (p: Perfil) => CONFIG_PERFIL[p];

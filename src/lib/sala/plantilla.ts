/**
 * Plantilla de una sala nueva: carpetas y checklist de evidencia por pilar (Caja, Riesgo, Evidencia)
 * y por tema. Es un borrador para que Fernando lo valide; cambiarlo aquí solo afecta a las salas nuevas.
 */

export const PILARES_SALA = {
  caja: "Caja",
  riesgo: "Riesgo",
  evidencia: "Evidencia",
} as const;
export type PilarSala = keyof typeof PILARES_SALA;

export const TEMAS_SALA = {
  legal: "Legal",
  tributario: "Tributario",
  financiero: "Financiero",
  comercial: "Comercial",
  operacional: "Operacional",
  datos_personales: "Datos personales",
} as const;
export type TemaSala = keyof typeof TEMAS_SALA;

export const ESTADOS_CHECKLIST = {
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  entregado: "Entregado",
  aprobado: "Aprobado",
  no_aplica: "No aplica",
} as const;
export type EstadoChecklist = keyof typeof ESTADOS_CHECKLIST;
/** Estados que el cliente puede poner; aprobado y no aplica son de la consultora. */
export const ESTADOS_CLIENTE: EstadoChecklist[] = ["pendiente", "en_proceso", "entregado"];

export const CARPETA_CONSULTORA = "Arquivaloris: Valorización y Hoja de Ruta";

/** Carpetas iniciales: la de la consultora (fija) y una por tema. */
export const CARPETAS_INICIALES: { nombre: string; deConsultora: boolean }[] = [
  { nombre: CARPETA_CONSULTORA, deConsultora: true },
  ...Object.values(TEMAS_SALA).map((nombre) => ({ nombre, deConsultora: false })),
];

/** Documentos en lugar fijo. El modelo financiero va en la carpeta Financiero y lo puede subir el cliente. */
export const DOCUMENTOS_FIJOS = {
  valorizacion: { nombre: "Informe de Valorización Defendible", carpeta: CARPETA_CONSULTORA },
  hoja_ruta: { nombre: "Hoja de Ruta", carpeta: CARPETA_CONSULTORA },
  modelo: { nombre: "Modelo financiero", carpeta: TEMAS_SALA.financiero },
} as const;
export type TipoFijo = keyof typeof DOCUMENTOS_FIJOS;

export interface ItemPlantilla {
  pilar: PilarSala;
  tema: TemaSala;
  titulo: string;
  detalle?: string;
}

export const CHECKLIST_PLANTILLA: ItemPlantilla[] = [
  // Caja
  { pilar: "caja", tema: "financiero", titulo: "Flujo de caja a 13 semanas", detalle: "Saldo actual, cobros y pagos esperados, escenario base y estresado." },
  { pilar: "caja", tema: "financiero", titulo: "Cartolas bancarias de los últimos 12 meses" },
  { pilar: "caja", tema: "financiero", titulo: "Cartera de clientes por antigüedad (30, 60, 90 días)" },
  { pilar: "caja", tema: "financiero", titulo: "Deuda financiera vigente y calendario de pagos" },
  { pilar: "caja", tema: "financiero", titulo: "Uso de fondos de la ronda", detalle: "En qué se gasta el capital y en qué plazo." },
  { pilar: "caja", tema: "tributario", titulo: "Certificado de deuda fiscal (Tesorería)" },
  { pilar: "caja", tema: "tributario", titulo: "Formularios 29 de los últimos 12 meses" },
  // Riesgo
  { pilar: "riesgo", tema: "comercial", titulo: "Concentración de ventas en los principales clientes" },
  { pilar: "riesgo", tema: "comercial", titulo: "Contratos con clientes y proveedores clave" },
  { pilar: "riesgo", tema: "legal", titulo: "Escritura de constitución, estatutos y modificaciones" },
  { pilar: "riesgo", tema: "legal", titulo: "Certificado de vigencia y poderes" },
  { pilar: "riesgo", tema: "legal", titulo: "Pacto de accionistas o socios vigente" },
  { pilar: "riesgo", tema: "legal", titulo: "Juicios, contingencias y reclamos" },
  { pilar: "riesgo", tema: "legal", titulo: "Propiedad de marcas, dominios y software" },
  { pilar: "riesgo", tema: "operacional", titulo: "Procesos críticos y dependencia de personas clave" },
  { pilar: "riesgo", tema: "operacional", titulo: "Seguros vigentes" },
  { pilar: "riesgo", tema: "datos_personales", titulo: "Inventario de datos personales y responsable (Ley 21.719)" },
  { pilar: "riesgo", tema: "datos_personales", titulo: "Política de privacidad y contratos con encargados de datos" },
  // Evidencia
  { pilar: "evidencia", tema: "financiero", titulo: "Estados financieros de los últimos 3 años" },
  { pilar: "evidencia", tema: "financiero", titulo: "Estados financieros del año en curso (último cierre mensual)" },
  { pilar: "evidencia", tema: "financiero", titulo: "Margen por cliente, producto o línea de negocio" },
  { pilar: "evidencia", tema: "financiero", titulo: "Modelo financiero y supuestos", detalle: "Se sube en Modelo financiero; la app muestra el resumen." },
  { pilar: "evidencia", tema: "tributario", titulo: "Declaraciones de renta (F22) de los últimos 3 años" },
  { pilar: "evidencia", tema: "tributario", titulo: "Conciliación de ventas con el Registro de Compras y Ventas del SII" },
  { pilar: "evidencia", tema: "comercial", titulo: "Presentación a inversionistas (pitch)" },
  { pilar: "evidencia", tema: "comercial", titulo: "Mercado, competencia y plan comercial" },
  { pilar: "evidencia", tema: "operacional", titulo: "Organigrama y equipo directivo" },
  { pilar: "evidencia", tema: "operacional", titulo: "Sistemas en uso (ERP, contabilidad, CRM) y quién los administra" },
];

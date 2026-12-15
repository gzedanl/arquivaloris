/**
 * Plantilla de una sala nueva: carpetas y checklist de evidencia por pilar (Caja, Riesgo, Evidencia)
 * y por tema. Hay una plantilla por tipo de sala: empresa en marcha (con historia de ventas) y startup
 * (pre-semilla o semilla, recién creada o con MVP y sin ventas). Son borradores para que Fernando los
 * valide; cambiarlos aquí solo afecta a las salas nuevas.
 */

export const TIPOS_SALA = {
  en_marcha: "Empresa en marcha",
  startup: "Startup (pre-semilla o semilla)",
} as const;
export type TipoSala = keyof typeof TIPOS_SALA;

export const INSTRUMENTOS = {
  acciones: "Acciones",
  nota_convertible: "Nota convertible",
  safe: "SAFE",
} as const;
export type Instrumento = keyof typeof INSTRUMENTOS;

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

export type TipoFijo = "valorizacion" | "hoja_ruta" | "modelo";

/**
 * Documentos en lugar fijo. El modelo financiero va en la carpeta Financiero y lo puede subir el cliente.
 * Sin ventas no sirven flujos descontados ni múltiplos: en una startup el informe de la consultora es
 * una tesis de inversión con métodos de etapa temprana (Berkus, scorecard, método VC).
 */
export function documentosFijos(tipo: TipoSala): Record<TipoFijo, { nombre: string; carpeta: string }> {
  return {
    valorizacion: {
      nombre: tipo === "startup" ? "Tesis de inversión y valorización" : "Informe de Valorización Defendible",
      carpeta: CARPETA_CONSULTORA,
    },
    hoja_ruta: { nombre: "Hoja de Ruta", carpeta: CARPETA_CONSULTORA },
    modelo: { nombre: tipo === "startup" ? "Modelo financiero proyectado" : "Modelo financiero", carpeta: TEMAS_SALA.financiero },
  };
}

export interface ItemPlantilla {
  pilar: PilarSala;
  tema: TemaSala;
  titulo: string;
  detalle?: string;
}

/** Empresa en marcha: pide historia financiera y tributaria. */
export const CHECKLIST_EN_MARCHA: ItemPlantilla[] = [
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

/**
 * Startup recién creada o con MVP y sin ventas: en vez de historia, pide runway, validación del problema,
 * métricas del producto y que la propiedad intelectual y el equipo estén amarrados a la empresa.
 */
export const CHECKLIST_STARTUP: ItemPlantilla[] = [
  // Caja
  { pilar: "caja", tema: "financiero", titulo: "Runway y gasto mensual (burn)", detalle: "Caja disponible, gasto mensual y meses que alcanza sin la ronda." },
  { pilar: "caja", tema: "financiero", titulo: "Uso de fondos y los hitos que financia", detalle: "En qué se gasta el capital en los próximos 12 a 24 meses y qué hito se logra con él." },
  { pilar: "caja", tema: "legal", titulo: "Cap table actual y dilución de esta ronda", detalle: "Socios, porcentajes, opciones o notas vigentes y cómo queda después de la ronda." },
  { pilar: "caja", tema: "financiero", titulo: "Aportes, préstamos de socios y subsidios recibidos", detalle: "Incluye fondos públicos (CORFO, ANID u otros) y sus compromisos." },
  { pilar: "caja", tema: "tributario", titulo: "Inicio de actividades y situación tributaria al día" },
  // Riesgo
  { pilar: "riesgo", tema: "legal", titulo: "Constitución de la sociedad o plan para constituirla", detalle: "Escritura y estatutos de la SpA, o cuándo y cómo se constituirá." },
  { pilar: "riesgo", tema: "legal", titulo: "Pacto de socios con vesting de fundadores" },
  { pilar: "riesgo", tema: "legal", titulo: "Propiedad intelectual a nombre de la empresa", detalle: "Código, marca, dominio y diseños cedidos a la sociedad, incluso lo hecho por terceros." },
  { pilar: "riesgo", tema: "operacional", titulo: "Dedicación de los fundadores", detalle: "Quién está a tiempo completo y desde cuándo." },
  { pilar: "riesgo", tema: "legal", titulo: "Regulación del rubro y permisos necesarios" },
  { pilar: "riesgo", tema: "datos_personales", titulo: "Datos personales que trata el MVP y su resguardo (Ley 21.719)" },
  // Evidencia
  { pilar: "evidencia", tema: "comercial", titulo: "Presentación a inversionistas (pitch)" },
  { pilar: "evidencia", tema: "comercial", titulo: "Validación del problema", detalle: "Entrevistas, cartas de intención, pilotos o lista de espera." },
  { pilar: "evidencia", tema: "comercial", titulo: "Métricas del MVP", detalle: "Usuarios activos, retención, conversión o lo que mejor muestre tracción." },
  { pilar: "evidencia", tema: "comercial", titulo: "Mercado, competencia y modelo de negocio" },
  { pilar: "evidencia", tema: "operacional", titulo: "Equipo fundador y asesores", detalle: "Experiencia relevante, roles y brechas del equipo." },
  { pilar: "evidencia", tema: "operacional", titulo: "Demo o acceso al producto" },
  { pilar: "evidencia", tema: "financiero", titulo: "Modelo financiero proyectado y supuestos", detalle: "Se sube en Modelo financiero; la app muestra el resumen." },
];

export function plantillaChecklist(tipo: TipoSala): ItemPlantilla[] {
  return tipo === "startup" ? CHECKLIST_STARTUP : CHECKLIST_EN_MARCHA;
}

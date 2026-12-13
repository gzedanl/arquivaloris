/**
 * Banco de preguntas del Diagnóstico en línea.
 *
 * BORRADOR: las preguntas de Caja, Riesgo y Evidencia (Arquitectura Financiable)
 * son contenido provisional y deben ser escritas o validadas por Fernando.
 * Las de Dato, Flujo y Control (Arquitectura Operable) son el borrador de las
 * "7 preguntas tecnológicas" de la propuesta, para validar con AXIS.
 *
 * Regla general: cada pregunta tiene cinco respuestas de 1 a 5 puntos y la
 * opción "No sé" vale 1, porque no saberlo ya es una brecha.
 *
 * Si cambias textos u opciones, sube VERSION_PREGUNTAS: cada diagnóstico guarda
 * la versión con que se respondió para que su puntaje sea reproducible.
 */

export const VERSION_PREGUNTAS = "2026-12-borrador-1";

export type Triada = "financiable" | "operable";
export type PilarId = "caja" | "riesgo" | "evidencia" | "dato" | "flujo" | "control";

export interface Pilar {
  id: PilarId;
  nombre: string;
  triada: Triada;
  descripcion: string;
}

export const PILARES: Pilar[] = [
  { id: "caja", nombre: "Caja", triada: "financiable", descripcion: "¿Tendrás el dinero cuando lo necesites?" },
  { id: "riesgo", nombre: "Riesgo", triada: "financiable", descripcion: "¿Qué tan expuesta está la empresa a clientes y deuda?" },
  { id: "evidencia", nombre: "Evidencia", triada: "financiable", descripcion: "¿Puedes demostrar tus cifras a un tercero?" },
  { id: "dato", nombre: "Dato", triada: "operable", descripcion: "¿Tus números están registrados, cuadrados y a tiempo?" },
  { id: "flujo", nombre: "Flujo", triada: "operable", descripcion: "¿Los procesos siguen sin depender de una persona?" },
  { id: "control", nombre: "Control", triada: "operable", descripcion: "¿Quedan registradas las decisiones y los datos personales?" },
];

export const TRIADAS: Record<Triada, { nombre: string; pilares: PilarId[] }> = {
  financiable: { nombre: "Financiable", pilares: ["caja", "riesgo", "evidencia"] },
  operable: { nombre: "Operable", pilares: ["dato", "flujo", "control"] },
};

export interface Opcion {
  puntos: 1 | 2 | 3 | 4 | 5;
  texto: string;
}

export interface Pregunta {
  id: string;
  pilar: PilarId;
  texto: string;
  ayuda?: string;
  /** Texto corto para mostrar la brecha en el resultado y el informe. */
  brecha: string;
  opciones: Opcion[];
  /** Pregunta abierta sin puntaje que se muestra junto a esta. */
  abierta?: { id: string; texto: string; placeholder?: string };
}

export const PREGUNTAS: Pregunta[] = [
  // ---------- Caja (borrador, validar con Fernando) ----------
  {
    id: "K1",
    pilar: "caja",
    texto: "¿Cuántos días tardas, en promedio, en cobrar una venta a crédito?",
    brecha: "Los días de cobro son altos o no se conocen.",
    opciones: [
      { puntos: 1, texto: "Más de 90 días, o no lo sé" },
      { puntos: 2, texto: "61 a 90 días" },
      { puntos: 3, texto: "46 a 60 días" },
      { puntos: 4, texto: "31 a 45 días" },
      { puntos: 5, texto: "30 días o menos, o vendemos al contado" },
    ],
  },
  {
    id: "K2",
    pilar: "caja",
    texto: "¿Qué parte de la cartera por cobrar tiene más de 30 días de atraso?",
    brecha: "Una parte importante de la cartera está atrasada o no se mide.",
    opciones: [
      { puntos: 1, texto: "No lo sé" },
      { puntos: 2, texto: "Más del 30%" },
      { puntos: 3, texto: "Entre 16% y 30%" },
      { puntos: 4, texto: "Entre 6% y 15%" },
      { puntos: 5, texto: "5% o menos" },
    ],
  },
  {
    id: "K3",
    pilar: "caja",
    texto: "¿Sabes cuánta caja tendrás dentro de 8 semanas?",
    brecha: "No hay una proyección de caja confiable.",
    opciones: [
      { puntos: 1, texto: "No, nos enteramos cuando falta" },
      { puntos: 2, texto: "Tengo una idea aproximada, de memoria" },
      { puntos: 3, texto: "Hacemos una proyección en planilla de vez en cuando" },
      { puntos: 4, texto: "Proyectamos semana a semana en una planilla" },
      { puntos: 5, texto: "Proyectamos cada semana con cobros y pagos esperados, y la comparamos con lo real" },
    ],
  },
  // ---------- Riesgo (borrador, validar con Fernando) ----------
  {
    id: "R1",
    pilar: "riesgo",
    texto: "¿Qué parte de tus ventas se llevan tus 3 mayores clientes?",
    brecha: "Las ventas dependen de pocos clientes, o no se sabe cuánto.",
    opciones: [
      { puntos: 1, texto: "No lo sé" },
      { puntos: 2, texto: "Más del 60%" },
      { puntos: 3, texto: "Entre 41% y 60%" },
      { puntos: 4, texto: "Entre 21% y 40%" },
      { puntos: 5, texto: "20% o menos" },
    ],
  },
  {
    id: "R2",
    pilar: "riesgo",
    texto: "¿Tienes deuda que vence en los próximos 12 meses sin un plan de pago?",
    brecha: "Hay deuda por vencer sin un plan de pago claro.",
    opciones: [
      { puntos: 1, texto: "No sé cuánta deuda vence en 12 meses" },
      { puntos: 2, texto: "Sí, y hoy no sabemos cómo pagarla" },
      { puntos: 3, texto: "Sí, y la estamos renegociando" },
      { puntos: 4, texto: "Toda tiene plan de pago, pero ajustado" },
      { puntos: 5, texto: "Toda tiene un plan holgado, o no tenemos deuda" },
    ],
  },
  // ---------- Evidencia (borrador, validar con Fernando) ----------
  {
    id: "E1",
    pilar: "evidencia",
    texto: "¿Tus estados financieros están al día?",
    brecha: "Los estados financieros no están al día.",
    opciones: [
      { puntos: 1, texto: "No lo sé, o no tenemos" },
      { puntos: 2, texto: "Solo el balance anual para impuestos, con atraso" },
      { puntos: 3, texto: "El balance anual está al día" },
      { puntos: 4, texto: "Tenemos estados mensuales, con uno o dos meses de atraso" },
      { puntos: 5, texto: "Estados mensuales al día, revisados por contador o auditor" },
    ],
  },
  {
    id: "E2",
    pilar: "evidencia",
    texto: "¿Conoces el margen por cliente o por producto?",
    brecha: "No se conoce el margen por cliente o producto.",
    opciones: [
      { puntos: 1, texto: "No" },
      { puntos: 2, texto: "Solo el margen total de la empresa" },
      { puntos: 3, texto: "Un margen aproximado por producto" },
      { puntos: 4, texto: "Margen por producto y por cliente, en planilla" },
      { puntos: 5, texto: "Margen por cliente, producto y canal, con costo de servir, cada mes" },
    ],
  },
  {
    id: "E3",
    pilar: "evidencia",
    texto: "Si un banco o un inversionista te pide tus cifras, ¿en cuánto tiempo podrías mostrárselas con respaldo?",
    brecha: "Mostrar las cifras a un tercero tomaría demasiado tiempo.",
    opciones: [
      { puntos: 1, texto: "No podríamos, o no lo sé" },
      { puntos: 2, texto: "Más de un mes" },
      { puntos: 3, texto: "Entre una y cuatro semanas" },
      { puntos: 4, texto: "En una semana" },
      { puntos: 5, texto: "En 48 horas, con respaldo" },
    ],
  },
  // ---------- Dato (borrador de la propuesta, validar con AXIS) ----------
  {
    id: "D1",
    pilar: "dato",
    texto: "¿Dónde registras ventas, inventario y cobranza?",
    brecha: "Ventas, inventario y cobranza no están en un sistema integrado.",
    opciones: [
      { puntos: 1, texto: "Cuaderno o WhatsApp" },
      { puntos: 2, texto: "Planillas Excel sueltas" },
      { puntos: 3, texto: "Software de facturación o contable, sin ERP" },
      { puntos: 4, texto: "ERP, con algunas planillas al lado" },
      { puntos: 5, texto: "ERP integrado, sin planillas paralelas" },
    ],
    abierta: { id: "sistema", texto: "¿Qué sistema usas?", placeholder: "Por ejemplo: Defontana, Softland, Bsale, Excel…" },
  },
  {
    id: "D2",
    pilar: "dato",
    texto: "¿Cuadran las ventas de tu sistema con el Registro de Compras y Ventas del SII?",
    brecha: "Las ventas no se cuadran regularmente con el SII.",
    opciones: [
      { puntos: 1, texto: "No sé, nunca lo revisamos" },
      { puntos: 2, texto: "Hay diferencias que no sabemos explicar" },
      { puntos: 3, texto: "Se cuadra a mano una vez al año" },
      { puntos: 4, texto: "Se cuadra a mano cada mes" },
      { puntos: 5, texto: "Se revisa de forma automática cada mes" },
    ],
  },
  {
    id: "D3",
    pilar: "dato",
    texto: "¿Cuántos días después del cierre tienes los números del mes (ventas, margen y cartera)?",
    brecha: "Los números del mes llegan tarde.",
    opciones: [
      { puntos: 1, texto: "Más de 30 días, o no los tengo" },
      { puntos: 2, texto: "16 a 30 días" },
      { puntos: 3, texto: "8 a 15 días" },
      { puntos: 4, texto: "2 a 7 días" },
      { puntos: 5, texto: "Al día siguiente o en línea" },
    ],
  },
  // ---------- Flujo ----------
  {
    id: "F1",
    pilar: "flujo",
    texto: "Si la persona que lleva la cobranza o los pedidos falta dos semanas, ¿qué pasa?",
    brecha: "Cobranza o pedidos dependen de una sola persona.",
    opciones: [
      { puntos: 1, texto: "El proceso se detiene" },
      { puntos: 2, texto: "Otra persona lo hace a medias y con atraso" },
      { puntos: 3, texto: "Sigue con instrucciones informales" },
      { puntos: 4, texto: "Sigue con un procedimiento escrito" },
      { puntos: 5, texto: "Sigue solo: el sistema indica qué hacer y a quién" },
    ],
  },
  {
    id: "F2",
    pilar: "flujo",
    texto: "¿Cuántas horas a la semana se van en tareas a mano que se repiten (digitar pedidos, recordar cobros, armar reportes)?",
    ayuda: "Suma las horas de todo el equipo.",
    brecha: "Muchas horas semanales se van en tareas manuales repetitivas.",
    opciones: [
      { puntos: 1, texto: "Más de 40 horas" },
      { puntos: 2, texto: "21 a 40 horas" },
      { puntos: 3, texto: "11 a 20 horas" },
      { puntos: 4, texto: "5 a 10 horas" },
      { puntos: 5, texto: "Menos de 5 horas" },
    ],
  },
  // ---------- Control ----------
  {
    id: "C1",
    pilar: "control",
    texto: "¿Tienes un inventario de los datos personales que manejas (clientes, trabajadores, proveedores) y de quién accede a ellos?",
    brecha: "No hay inventario de datos personales (Ley 21.719).",
    opciones: [
      { puntos: 1, texto: "No sé qué es" },
      { puntos: 2, texto: "Conocemos la Ley 21.719, pero no empezamos" },
      { puntos: 3, texto: "Lo estamos armando" },
      { puntos: 4, texto: "Existe, pero no se actualiza" },
      { puntos: 5, texto: "Existe, tiene responsable y se revisa al menos una vez al año" },
    ],
  },
  {
    id: "C2",
    pilar: "control",
    texto: "¿Cómo quedan registradas las aprobaciones de descuentos, crédito a clientes y pagos?",
    brecha: "Las aprobaciones de descuentos, crédito y pagos no quedan registradas.",
    opciones: [
      { puntos: 1, texto: "No hay aprobación formal" },
      { puntos: 2, texto: "Se aprueban de palabra" },
      { puntos: 3, texto: "Por correo o WhatsApp" },
      { puntos: 4, texto: "En el sistema, solo algunos casos" },
      { puntos: 5, texto: "En el sistema, con regla y rastro para todos" },
    ],
  },
];

/** Bloque 1: datos básicos de la empresa (sin puntaje). */
export const DATOS_BASICOS = {
  rubro: {
    texto: "¿En qué rubro está tu empresa?",
    opciones: [
      "Distribución mayorista",
      "Comercio minorista",
      "Manufactura",
      "Alimentos y agro",
      "Servicios",
      "Construcción",
      "Tecnología",
      "Otro",
    ],
  },
  ventas: {
    texto: "¿Cuánto vende tu empresa al año?",
    ayuda: "Tramos de tamaño del SII.",
    opciones: [
      { id: "micro", texto: "Menos de 2.400 UF (unos $100 millones)" },
      { id: "pequena", texto: "2.400 a 25.000 UF (hasta unos $1.000 millones)" },
      { id: "mediana", texto: "25.000 a 100.000 UF (hasta unos $4.200 millones)" },
      { id: "grande", texto: "Más de 100.000 UF" },
      { id: "nd", texto: "Prefiero no decirlo" },
    ],
  },
  clientes: {
    texto: "¿Cuántos clientes activos tienes?",
    opciones: [
      { id: "lt20", texto: "Menos de 20" },
      { id: "20-100", texto: "20 a 100" },
      { id: "101-500", texto: "101 a 500" },
      { id: "gt500", texto: "Más de 500" },
    ],
  },
} as const;

export type TramoVentas = (typeof DATOS_BASICOS.ventas.opciones)[number]["id"];
export type TramoClientes = (typeof DATOS_BASICOS.clientes.opciones)[number]["id"];

export const preguntaPorId = new Map(PREGUNTAS.map((p) => [p.id, p]));
export const pilarPorId = new Map(PILARES.map((p) => [p.id, p]));

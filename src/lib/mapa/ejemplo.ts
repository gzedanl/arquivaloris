import type { Cuestionario } from "./motor";

/**
 * Cuestionario FICTICIO, solo para el modo demostración, las pruebas y como modelo del formato.
 * El cuestionario real se carga en /erp/servicios/mapa y vive en la base.
 */
export const CUESTIONARIO_EJEMPLO: Cuestionario = {
  introduccion: "Cuestionario de ejemplo. Recorre tres áreas de una panadería ficticia y anota de qué depende cada una.",
  bloques: [
    { id: "horno", nombre: "Horno (ejemplo)", pregunta: "¿Qué necesita el horno para encender cada mañana?", ejemplo: "Por ejemplo: el gas" },
    { id: "mostrador", nombre: "Mostrador (ejemplo)", pregunta: "¿Qué necesita el mostrador para vender?", ejemplo: "Por ejemplo: la máquina de pago" },
    { id: "reparto", nombre: "Reparto (ejemplo)", pregunta: "¿Qué necesita el reparto para salir a tiempo?", ejemplo: "Por ejemplo: la camioneta" },
  ],
  preguntas: {
    elemento: "¿Qué es?",
    funcion: "¿Para qué sirve?",
    importancia: "Si falta, ¿qué pasa?",
    alternativa: "¿Hay reemplazo?",
    capacidad: "¿El reemplazo alcanza?",
    preparacion: "¿El reemplazo está listo?",
    recuperacion: "¿Cuánto demora volver a funcionar?",
    tolerancia: "¿Cuánto se puede esperar?",
  },
  opciones: {
    importancia: { alta: "No se puede abrir", media: "Se atiende a medias", baja: "Casi no se nota" },
    alternativa: { si: "Sí", no: "No", no_se: "No sé" },
    capacidad: { suficiente: "Sí", parcial: "A medias", insuficiente: "No" },
    preparacion: { lista: "Sí", en_desarrollo: "Casi", no: "No" },
    tiempos: [
      { id: "un_dia", texto: "Un día" },
      { id: "una_semana", texto: "Una semana" },
      { id: "un_mes", texto: "Un mes" },
    ],
  },
  reglas: [
    { si: { aTiempo: ["no_se"] }, nivel: "por_verificar", interpretacion: "Ejemplo: falta saber los tiempos." },
    { si: { alternativa: ["si"], preparacion: ["lista"] }, nivel: "controlada", interpretacion: "Ejemplo: el reemplazo está listo." },
    { si: { importancia: ["alta"], aTiempo: ["no"] }, nivel: "critica", interpretacion: "Ejemplo: no vuelve a tiempo." },
    { si: { alternativa: ["si", "no"] }, nivel: "relevante", interpretacion: "Ejemplo: conviene mirarlo." },
  ],
  preguntaEstrategica: "¿Qué harías mañana sin {elemento}?",
  prioridad: { critica: "Busca hoy un reemplazo para {elemento}.", relevante: "Prepara un reemplazo para {elemento}." },
};

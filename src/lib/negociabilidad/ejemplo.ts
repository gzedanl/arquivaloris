import type { Modelo, Tipo } from "./motor";

/**
 * Modelo FICTICIO, solo para el modo demostración, las pruebas y como modelo del formato. Sus preguntas, pesos y
 * límites son inventados. El real se carga en /erp/servicios/capital y vive en la base.
 */
const pregunta = (id: string, bloque: string, tipo: Tipo): Modelo["preguntas"][number] => ({
  id,
  bloque,
  tipo,
  tema: `Tema ${id} (ejemplo)`,
  texto: `¿Pregunta de ejemplo ${id}?`,
  peso: 1,
  opciones: ["Nada", "Poco", "Algo", "Bastante", "Todo"].map((texto, puntos) => ({ texto: `${texto} (ejemplo)`, puntos })),
  senal: `Señal de ejemplo de ${id}.`,
  consecuencia: "Consecuencia de ejemplo.",
  accion: "Acción de ejemplo.",
  accionDeFondo: "Acción de fondo de ejemplo.",
  evidencia: "Documento de ejemplo.",
});
const bloque = (id: string, nombre: string) => ({ id, nombre: `${nombre} (ejemplo)`, peso: 1, relevancia: { credito: 1, inversion: 1 } });

export const MODELO_EJEMPLO: Modelo = {
  introduccion: "Cuestionario de ejemplo, con preguntas y pesos inventados. No sirve para evaluar una empresa real.",
  verificaciones: [
    { id: "V1", pregunta: "¿Verificación de ejemplo 1?", titulo: "Condición de ejemplo 1", texto: "Texto de ejemplo." },
    { id: "V2", pregunta: "¿Verificación de ejemplo 2?", titulo: "Condición de ejemplo 2", texto: "Texto de ejemplo.", confianza: { si: 10, noSe: 5, maximo: 70 } },
  ],
  bloques: [bloque("alternativas", "Alternativas"), bloque("caja", "Caja"), bloque("personas", "Personas")],
  preguntas: [
    pregunta("A1", "alternativas", "transaccional"),
    pregunta("A2", "alternativas", "transaccional"),
    pregunta("B1", "caja", "financiera"),
    pregunta("B2", "caja", "financiera"),
    pregunta("C1", "personas", "estructural"),
    pregunta("C2", "personas", "estructural"),
  ],
  opcionalidad: { bloque: "alternativas", peso: 50 },
  solvencia: { peso: 2, desdeBalance: true },
  niveles: [
    { id: "rojo", hasta: 30, nombre: "Rojo (ejemplo)", descripcion: "Nivel bajo de ejemplo.", tono: "alerta" },
    { id: "amarillo", hasta: 60, nombre: "Amarillo (ejemplo)", descripcion: "Nivel medio de ejemplo.", tono: "atencion" },
    { id: "verde", hasta: 100, nombre: "Verde (ejemplo)", descripcion: "Nivel alto de ejemplo.", tono: "bien" },
  ],
  confianza: { sinSolvencia: { resta: 30, maximo: 60 }, unSoloPeriodo: 10, noSe: { resta: 10, restaMaxima: 20 }, alta: 75, media: 50 },
};

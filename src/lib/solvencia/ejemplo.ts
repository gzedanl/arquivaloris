import type { Modelo } from "./motor";

/**
 * Modelo FICTICIO, solo para el modo demostración, las pruebas y como modelo del formato. Sus pesos y límites son
 * inventados y no sirven para evaluar una empresa. El real se carga en /erp/servicios/solvencia y vive en la base.
 */
const razon = (medio: number) => ({
  peso: 1,
  descripcion: "Descripción de ejemplo.",
  tramos: [
    { hasta: 0, incluye: false, puntos: 0 },
    { hasta: medio, incluye: true, puntos: 50 },
    { hasta: null, incluye: false, puntos: 100 },
  ],
});

export const MODELO_EJEMPLO: Modelo = {
  introduccion: "Modelo de ejemplo, con pesos y límites inventados. No sirve para evaluar una empresa real.",
  indicadores: {
    ebitda_activos: razon(30),
    patrimonio_activos: razon(50),
    liquidez: { ...razon(3), sinPasivos: 100 },
    prueba_acida: { ...razon(3), sinPasivos: 100 },
    ventas_activos: razon(3),
    tendencia: {
      peso: 5,
      descripcion: "Descripción de ejemplo.",
      puntos: { recupera: 60, mejora_negativo: 20, empeora_negativo: 0, crece: 100, cae: 60, pasa_a_negativo: 0, sin_comparacion: 50 },
    },
  },
  niveles: [
    { id: "rojo", hasta: 30, nombre: "Rojo (ejemplo)", descripcion: "Nivel bajo de ejemplo.", tono: "alerta" },
    { id: "amarillo", hasta: 60, nombre: "Amarillo (ejemplo)", descripcion: "Nivel medio de ejemplo.", tono: "atencion" },
    { id: "verde", hasta: 100, nombre: "Verde (ejemplo)", descripcion: "Nivel alto de ejemplo.", tono: "bien" },
  ],
  alertas: [{ indicador: "liquidez", menorQue: 1, titulo: "Alerta de ejemplo", texto: "La liquidez es menor que 1.", nivelMaximo: "amarillo" }],
};

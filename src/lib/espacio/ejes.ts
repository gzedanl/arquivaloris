/** Los seis ejes del método de Arquivaloris, en pares: cada eje financiable se apoya en uno operable. */
export const EJES = ["evidencia", "caja", "riesgo", "dato", "flujo", "control"] as const;
export type Eje = (typeof EJES)[number];

export type Arquitectura = "financiable" | "operable";

export const INFO_EJE: Record<Eje, { nombre: string; arquitectura: Arquitectura; pregunta: string }> = {
  evidencia: { nombre: "Evidencia", arquitectura: "financiable", pregunta: "¿Los números se pueden demostrar con respaldo?" },
  caja: { nombre: "Caja", arquitectura: "financiable", pregunta: "¿Cuánta caja genera la empresa y cuándo entra?" },
  riesgo: { nombre: "Riesgo", arquitectura: "financiable", pregunta: "¿Qué puede salir mal y cuánto pesa?" },
  dato: { nombre: "Dato", arquitectura: "operable", pregunta: "¿Dónde vive la información y si cuadra?" },
  flujo: { nombre: "Flujo", arquitectura: "operable", pregunta: "¿La información pasa sola o depende de planillas a mano?" },
  control: { nombre: "Control", arquitectura: "operable", pregunta: "¿Quién ve y aprueba qué?" },
};

/** Evidencia necesita Dato, Caja necesita Flujo y Riesgo necesita Control. */
export const PARES: readonly [Eje, Eje][] = [
  ["evidencia", "dato"],
  ["caja", "flujo"],
  ["riesgo", "control"],
];

export const NOMBRE_ARQUITECTURA: Record<Arquitectura, string> = {
  financiable: "Arquitectura Financiable",
  operable: "Arquitectura Operable",
};

export interface PuntajeEje {
  eje: Eje;
  /** 1 a 5 */
  puntaje: number;
  hallazgo: string | null;
}

/** Promedio de 1 a 5 de cada arquitectura con los ejes que tienen puntaje; null si no hay ninguno. */
export function promedios(ejes: PuntajeEje[]): Record<Arquitectura, number | null> {
  const de = (a: Arquitectura) => {
    const xs = ejes.filter((e) => INFO_EJE[e.eje].arquitectura === a && e.puntaje >= 1 && e.puntaje <= 5).map((e) => e.puntaje);
    return xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null;
  };
  return { financiable: de("financiable"), operable: de("operable") };
}

/** El eje más débil (menor puntaje; en empate, el primero del método). null si no hay puntajes. */
export function ejeMasDebil(ejes: PuntajeEje[]): PuntajeEje | null {
  const con = EJES.map((e) => ejes.find((x) => x.eje === e)).filter((x): x is PuntajeEje => Boolean(x));
  return con.reduce<PuntajeEje | null>((min, x) => (!min || x.puntaje < min.puntaje ? x : min), null);
}

/**
 * Simulador de Negociación de capital: cuánto cuesta aceptar peores condiciones en un crédito o en un aumento de
 * capital. Son fórmulas financieras estándar y se calculan en el navegador; nada se guarda.
 */
export interface EntradaDeuda {
  monto: number;
  /** Tasa anual en porcentaje: 8 es 8%. */
  tasa: number;
  anios: number;
  pagosPorAnio: number;
  /** cuota: cuota fija (sistema francés). vencimiento: solo intereses y el capital completo al final. */
  tipo: "cuota" | "vencimiento";
}

export interface EscenarioDeuda {
  /** Puntos de tasa sobre la oferta base. */
  puntos: number;
  tasa: number;
  /** Cuota fija, o interés de cada periodo si el capital se paga al final. */
  pago: number;
  intereses: number;
  /** Intereses de más frente a la oferta base. */
  diferencia: number;
}

export const PUNTOS_TASA = [0, 0.5, 1, 2];

/** null si los datos no permiten calcular. */
export function simularDeuda(e: EntradaDeuda): EscenarioDeuda[] | null {
  const n = Math.round(e.anios * e.pagosPorAnio);
  // El plazo tiene que ser un número entero de pagos: 2,5 años con pagos anuales no existe
  if (!(e.monto > 0) || !(e.tasa >= 0) || e.tasa > 100 || n < 1 || n > 600 || Math.abs(n - e.anios * e.pagosPorAnio) > 1e-6) return null;
  const calcular = (tasa: number) => {
    const r = tasa / 100 / e.pagosPorAnio;
    if (e.tipo === "vencimiento") return { pago: e.monto * r, intereses: e.monto * r * n };
    const pago = r === 0 ? e.monto / n : (e.monto * r) / (1 - Math.pow(1 + r, -n));
    return { pago, intereses: pago * n - e.monto };
  };
  const base = calcular(e.tasa).intereses;
  return PUNTOS_TASA.map((puntos) => {
    const c = calcular(e.tasa + puntos);
    return { puntos, tasa: e.tasa + puntos, ...c, diferencia: c.intereses - base };
  });
}

export interface EntradaCapital {
  /** Valor de la empresa antes del aporte. */
  valorPrevio: number;
  aporte: number;
  /** Participación que pide el inversionista, en porcentaje. */
  participacion: number;
}

export interface ResultadoCapital {
  valorPosterior: number;
  /** Participación que corresponde al aporte, en porcentaje. */
  justa: number;
  /** Puntos que pide de más (positivo) o de menos (negativo). */
  diferencia: number;
  /** Lo que valen esos puntos de diferencia. */
  valorDiferencia: number;
  valorPunto: number;
  /** Valor previo que implica lo que pide el inversionista. */
  valorPrevioImplicito: number;
  situacion: "pide_mas" | "alineada" | "pide_menos";
}

/** Diferencias de hasta un cuarto de punto se consideran alineadas. */
const TOLERANCIA = 0.25;

/** Valor de la empresa antes del aporte: EBITDA por múltiplo, menos la deuda neta. */
export const valorPorMultiplo = (ebitda: number, multiplo: number, deudaNeta: number) => ebitda * multiplo - deudaNeta;

/** null si los datos no permiten calcular (por ejemplo, si el valor de la empresa no es positivo). */
export function simularCapital({ valorPrevio, aporte, participacion }: EntradaCapital): ResultadoCapital | null {
  if (!(valorPrevio > 0) || !(aporte > 0) || !(participacion > 0) || participacion >= 100) return null;
  const valorPosterior = valorPrevio + aporte;
  const justa = (aporte / valorPosterior) * 100;
  const diferencia = participacion - justa;
  return {
    valorPosterior,
    justa,
    diferencia,
    valorDiferencia: (Math.abs(diferencia) / 100) * valorPosterior,
    valorPunto: valorPosterior / 100,
    valorPrevioImplicito: aporte / (participacion / 100) - aporte,
    situacion: diferencia > TOLERANCIA ? "pide_mas" : diferencia < -TOLERANCIA ? "pide_menos" : "alineada",
  };
}

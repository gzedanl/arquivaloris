/**
 * Motor de puntaje del Diagnóstico en línea.
 *
 * 1. Índice por pilar (1 a 5): promedio (ponderado) de sus preguntas.
 * 2. Puntaje de cada tríada (0 a 100): promedio (ponderado) de sus tres
 *    índices, llevado a escala: (promedio − 1) ÷ 4 × 100.
 * 3. Brechas: preguntas con 1 o 2 puntos, ordenadas de menor a mayor.
 * 4. Recomendaciones: reglas por umbral, editables en la configuración.
 *
 * Con todos los pesos en 1 el resultado es exactamente la fórmula de la propuesta.
 */
import { z } from "zod";
import { PILARES, PREGUNTAS, TRIADAS, type PilarId, type Triada, preguntaPorId } from "./preguntas";

// ---------------------------------------------------------------------------
// Configuración editable (pesos y reglas)
// ---------------------------------------------------------------------------

const peso = z.number().min(0).max(10);

export const configSchema = z.object({
  /** Peso de cada pregunta dentro de su pilar. */
  pesosPreguntas: z.record(z.string(), peso),
  /** Peso de cada pilar dentro de su tríada. */
  pesosPilares: z.record(z.string(), peso),
  reglas: z.object({
    /** Bajo este índice un pilar se considera débil. */
    umbralPilarDebil: z.number().min(1).max(5),
    /** Puntaje máximo para considerar "calificado" a un prospecto (necesita ayuda). */
    umbralCalificado: z.number().min(0).max(100),
    /** Tramos de ventas que se consideran del tamaño objetivo. */
    tramosObjetivo: z.array(z.string()),
  }),
});
export type ConfigPuntaje = z.infer<typeof configSchema>;

export const CONFIG_POR_DEFECTO: ConfigPuntaje = {
  pesosPreguntas: Object.fromEntries(PREGUNTAS.map((p) => [p.id, 1])),
  pesosPilares: Object.fromEntries(PILARES.map((p) => [p.id, 1])),
  reglas: {
    umbralPilarDebil: 3,
    umbralCalificado: 60,
    tramosObjetivo: ["pequena", "mediana", "grande"],
  },
};

/** Completa una configuración guardada con los valores por defecto (por si se agregan preguntas). */
export function normalizarConfig(raw: unknown): ConfigPuntaje {
  const parsed = configSchema.safeParse(raw);
  if (!parsed.success) return CONFIG_POR_DEFECTO;
  const c = parsed.data;
  return {
    pesosPreguntas: { ...CONFIG_POR_DEFECTO.pesosPreguntas, ...c.pesosPreguntas },
    pesosPilares: { ...CONFIG_POR_DEFECTO.pesosPilares, ...c.pesosPilares },
    reglas: { ...CONFIG_POR_DEFECTO.reglas, ...c.reglas },
  };
}

// ---------------------------------------------------------------------------
// Respuestas
// ---------------------------------------------------------------------------

export const respuestasSchema = z.object({
  rubro: z.string().min(1).max(60),
  ventas: z.enum(["micro", "pequena", "mediana", "grande", "nd"]),
  clientes: z.enum(["lt20", "20-100", "101-500", "gt500"]),
  sistema: z.string().max(120).optional().default(""),
  puntos: z
    .record(z.string(), z.number().int().min(1).max(5))
    .refine((p) => PREGUNTAS.every((q) => typeof p[q.id] === "number"), {
      message: "Faltan respuestas",
    })
    .refine((p) => Object.keys(p).every((id) => preguntaPorId.has(id)), {
      message: "Pregunta desconocida",
    }),
});
export type Respuestas = z.infer<typeof respuestasSchema>;

// ---------------------------------------------------------------------------
// Resultado
// ---------------------------------------------------------------------------

export interface Brecha {
  preguntaId: string;
  pilar: PilarId;
  puntos: number;
  texto: string;
}

export type RecomendacionId = "margen_y_caja" | "ley_21719" | "etapa_inicial" | "revision_informe";

export interface Recomendacion {
  id: RecomendacionId;
  titulo: string;
  detalle: string;
}

export interface Resultado {
  indices: Record<PilarId, number>;
  puntajes: Record<Triada, number>;
  brechas: Brecha[];
  recomendaciones: Recomendacion[];
  calificado: boolean;
}

const redondear = (n: number, dec = 1) => Math.round(n * 10 ** dec) / 10 ** dec;

function promedioPonderado(items: { valor: number; peso: number }[]): number {
  const total = items.reduce((s, i) => s + i.peso, 0);
  if (total === 0) return items.reduce((s, i) => s + i.valor, 0) / items.length;
  return items.reduce((s, i) => s + i.valor * i.peso, 0) / total;
}

export const aEscala100 = (indice: number) => Math.round(((indice - 1) / 4) * 100);

export const RECOMENDACIONES: Record<RecomendacionId, Omit<Recomendacion, "id">> = {
  margen_y_caja: {
    titulo: "Programa Margen y Caja",
    detalle:
      "Caja y Dato salieron bajos: hoy no ves a tiempo cuánto te deben ni qué clientes dejan margen. El programa Margen y Caja ordena la cartera, mide el margen real y proyecta la caja a 13 semanas.",
  },
  ley_21719: {
    titulo: "Revisión de cumplimiento de la Ley 21.719",
    detalle:
      "Control salió bajo. La Ley 21.719 de datos personales exige saber qué datos manejas y quién accede. Sugerimos una revisión de cumplimiento con DPOnet 360.",
  },
  etapa_inicial: {
    titulo: "Valorización Defendible y Hoja de Ruta",
    detalle:
      "Tu empresa tiene brechas que un banco o un inversionista va a notar. La etapa inicial mide el valor defendible de la empresa y prioriza qué cerrar primero.",
  },
  revision_informe: {
    titulo: "Revisión del informe con un consultor",
    detalle:
      "Tu empresa muestra una base sólida. Una conversación de 30 minutos sobre este informe ayuda a decidir el siguiente paso, por ejemplo preparar una ronda o un crédito.",
  },
};

export function calcularResultado(resp: Pick<Respuestas, "puntos" | "ventas">, config: ConfigPuntaje = CONFIG_POR_DEFECTO): Resultado {
  const indices = {} as Record<PilarId, number>;
  for (const pilar of PILARES) {
    const preguntas = PREGUNTAS.filter((p) => p.pilar === pilar.id);
    indices[pilar.id] = redondear(
      promedioPonderado(
        preguntas.map((p) => ({ valor: resp.puntos[p.id], peso: config.pesosPreguntas[p.id] ?? 1 })),
      ),
      2,
    );
  }

  const puntajes = {} as Record<Triada, number>;
  for (const [triada, def] of Object.entries(TRIADAS) as [Triada, (typeof TRIADAS)[Triada]][]) {
    const prom = promedioPonderado(
      def.pilares.map((id) => ({ valor: indices[id], peso: config.pesosPilares[id] ?? 1 })),
    );
    puntajes[triada] = aEscala100(prom);
  }

  const orden = new Map(PREGUNTAS.map((p, i) => [p.id, i]));
  const brechas: Brecha[] = PREGUNTAS.filter((p) => resp.puntos[p.id] <= 2)
    .map((p) => ({ preguntaId: p.id, pilar: p.pilar, puntos: resp.puntos[p.id], texto: p.brecha }))
    .sort((a, b) => a.puntos - b.puntos || orden.get(a.preguntaId)! - orden.get(b.preguntaId)!);

  const u = config.reglas.umbralPilarDebil;
  const ids: RecomendacionId[] = [];
  if (indices.dato < u && indices.caja < u) ids.push("margen_y_caja");
  if (indices.control < u) ids.push("ley_21719");
  const minimo = Math.min(puntajes.financiable, puntajes.operable);
  if (!ids.includes("margen_y_caja") && minimo < config.reglas.umbralCalificado) ids.push("etapa_inicial");
  if (ids.length === 0) ids.push("revision_informe");
  const recomendaciones = ids.map((id) => ({ id, ...RECOMENDACIONES[id] }));

  const calificado =
    config.reglas.tramosObjetivo.includes(resp.ventas) &&
    Math.min(puntajes.financiable, puntajes.operable) < config.reglas.umbralCalificado;

  return { indices, puntajes, brechas, recomendaciones, calificado };
}

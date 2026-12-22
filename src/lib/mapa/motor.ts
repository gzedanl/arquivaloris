/**
 * Mapa de dependencias: valida el cuestionario y clasifica las respuestas.
 *
 * Aquí solo está la mecánica. Las preguntas, las reglas de clasificación y los textos del resultado son
 * datos: viven en la base (dep_cuestionarios) y no en el repositorio, porque el repositorio es público.
 */
import { z } from "zod";

export const NIVELES = ["critica", "relevante", "controlada", "por_verificar"] as const;
export type Nivel = (typeof NIVELES)[number];
export const NOMBRE_NIVEL: Record<Nivel, { uno: string; varios: string }> = {
  critica: { uno: "Crítica", varios: "Críticas" },
  relevante: { uno: "Relevante", varios: "Relevantes" },
  controlada: { uno: "Controlada", varios: "Controladas" },
  por_verificar: { uno: "Por verificar", varios: "Por verificar" },
};

const IMPORTANCIA = ["alta", "media", "baja"] as const;
const ALTERNATIVA = ["si", "no", "no_se"] as const;
const CAPACIDAD = ["suficiente", "parcial", "insuficiente"] as const;
const PREPARACION = ["lista", "en_desarrollo", "no"] as const;
const A_TIEMPO = ["si", "no", "no_se"] as const;
export const NO_SE = "no_se";

const texto = (max = 600) => z.string().trim().min(1).max(max);
const idCorto = z.string().regex(/^[a-z0-9_]{1,40}$/, "usa minúsculas, números y guion bajo");
const opciones = <T extends readonly [string, ...string[]]>(ids: T) => z.object(Object.fromEntries(ids.map((i) => [i, texto(200)])) as Record<T[number], z.ZodString>);
const unicos = (l: { id: string }[]) => new Set(l.map((x) => x.id)).size === l.length;

const reglaSchema = z.strictObject({
  si: z
    .strictObject({
      importancia: z.array(z.enum(IMPORTANCIA)),
      alternativa: z.array(z.enum(ALTERNATIVA)),
      capacidad: z.array(z.enum(CAPACIDAD)),
      preparacion: z.array(z.enum(PREPARACION)),
      /** ¿Se recupera antes de que el daño sea significativo? */
      aTiempo: z.array(z.enum(A_TIEMPO)),
    })
    .partial(),
  nivel: z.enum(NIVELES),
  interpretacion: texto(),
});

export const cuestionarioSchema = z.strictObject({
  introduccion: texto(1500),
  bloques: z
    .array(z.strictObject({ id: idCorto, nombre: texto(100), pregunta: texto(), ejemplo: texto(300) }))
    .min(1)
    .max(30)
    .refine(unicos, "hay bloques con el mismo id"),
  preguntas: z.strictObject({
    elemento: texto(),
    funcion: texto(),
    importancia: texto(),
    alternativa: texto(),
    capacidad: texto(),
    preparacion: texto(),
    recuperacion: texto(),
    tolerancia: texto(),
  }),
  opciones: z.strictObject({
    importancia: opciones(IMPORTANCIA),
    alternativa: opciones(ALTERNATIVA),
    capacidad: opciones(CAPACIDAD),
    preparacion: opciones(PREPARACION),
    /** De menor a mayor. */
    tiempos: z.array(z.strictObject({ id: idCorto.refine((i) => i !== NO_SE, "no_se está reservado"), texto: texto(100) })).min(2).max(12).refine(unicos, "hay tiempos con el mismo id"),
  }),
  /** Se aplica la primera regla que calce; si ninguna calza, queda "por verificar". */
  reglas: z.array(reglaSchema).min(1).max(100),
  /** {elemento} y {funcion} se reemplazan por lo que respondió la empresa. */
  preguntaEstrategica: texto(),
  prioridad: z.strictObject({ critica: texto(), relevante: texto() }),
});
export type Cuestionario = z.infer<typeof cuestionarioSchema>;

const dependenciaSchema = z
  .strictObject({
    id: z.uuid(),
    elemento: texto(200),
    funcion: texto(300),
    importancia: z.enum(IMPORTANCIA),
    alternativa: z.enum(ALTERNATIVA),
    capacidad: z.enum(CAPACIDAD).nullable(),
    preparacion: z.enum(PREPARACION).nullable(),
    recuperacion: idCorto,
    tolerancia: idCorto,
  })
  .refine((d) => d.alternativa !== "si" || (d.capacidad && d.preparacion), "falta describir la alternativa");
export type Dependencia = z.infer<typeof dependenciaSchema>;

/** Respuestas por bloque. Un bloque ausente está sin responder; con la lista vacía, no tiene dependencias. */
export const respuestasSchema = z.record(idCorto, z.array(dependenciaSchema).max(30));
export type Respuestas = z.infer<typeof respuestasSchema>;

/** Revisa que las respuestas correspondan al cuestionario con que se responde el mapa. */
export function validarRespuestas(c: Cuestionario, crudo: unknown): Respuestas | null {
  const r = respuestasSchema.safeParse(crudo);
  if (!r.success) return null;
  const bloques = new Set(c.bloques.map((b) => b.id));
  const tiempos = new Set([NO_SE, ...c.opciones.tiempos.map((t) => t.id)]);
  const ids = new Set<string>();
  for (const [bloque, deps] of Object.entries(r.data)) {
    if (!bloques.has(bloque)) return null;
    for (const d of deps) {
      if (ids.has(d.id) || !tiempos.has(d.recuperacion) || !tiempos.has(d.tolerancia)) return null;
      ids.add(d.id);
    }
  }
  return r.data;
}

function aTiempo(c: Cuestionario, d: Dependencia): (typeof A_TIEMPO)[number] {
  const orden = (id: string) => c.opciones.tiempos.findIndex((t) => t.id === id);
  const [r, t] = [orden(d.recuperacion), orden(d.tolerancia)];
  if (r < 0 || t < 0) return "no_se";
  return r <= t ? "si" : "no";
}

export function clasificar(c: Cuestionario, d: Dependencia): { nivel: Nivel; interpretacion: string | null } {
  const hechos: Record<string, string | null> = {
    importancia: d.importancia,
    alternativa: d.alternativa,
    // Sin alternativa, lo que se haya marcado sobre ella no cuenta
    capacidad: d.alternativa === "si" ? d.capacidad : null,
    preparacion: d.alternativa === "si" ? d.preparacion : null,
    aTiempo: aTiempo(c, d),
  };
  const regla = c.reglas.find((r) =>
    Object.entries(r.si).every(([k, valores]) => {
      const v = hechos[k];
      return v !== null && (valores as string[]).includes(v);
    }),
  );
  return regla ? { nivel: regla.nivel, interpretacion: regla.interpretacion } : { nivel: "por_verificar", interpretacion: null };
}

export interface DependenciaClasificada extends Dependencia {
  bloque: string;
  nivel: Nivel;
  interpretacion: string | null;
  preguntaEstrategica: string;
}

export interface ResultadoMapa {
  dependencias: DependenciaClasificada[];
  conteo: Record<Nivel, number>;
  respondidos: number;
  totalBloques: number;
  /** Hasta tres, de la más urgente a la menos. */
  prioridades: { id: string; texto: string }[];
}

const rellenar = (plantilla: string, d: Dependencia) =>
  plantilla.replace(/\{(elemento|funcion)\}/g, (_, campo: "elemento" | "funcion") => d[campo]);

export function calcularMapa(c: Cuestionario, r: Respuestas): ResultadoMapa {
  const peso = (d: DependenciaClasificada) => NIVELES.indexOf(d.nivel) * 10 + IMPORTANCIA.indexOf(d.importancia);
  const dependencias = c.bloques
    .flatMap((b) =>
      (r[b.id] ?? []).map((d) => ({ ...d, bloque: b.id, ...clasificar(c, d), preguntaEstrategica: rellenar(c.preguntaEstrategica, d) })),
    )
    .sort((a, b) => peso(a) - peso(b));
  const conteo = Object.fromEntries(NIVELES.map((n) => [n, dependencias.filter((d) => d.nivel === n).length])) as Record<Nivel, number>;
  return {
    dependencias,
    conteo,
    respondidos: c.bloques.filter((b) => r[b.id]).length,
    totalBloques: c.bloques.length,
    prioridades: dependencias
      .filter((d) => d.nivel === "critica" || d.nivel === "relevante")
      .slice(0, 3)
      .map((d) => ({ id: d.id, texto: rellenar(c.prioridad[d.nivel as "critica" | "relevante"], d) })),
  };
}

/**
 * Índice de negociabilidad de capital: valida el modelo y calcula el resultado.
 *
 * Aquí solo está la mecánica. Las preguntas, los puntajes, los pesos y los textos son datos: viven en la base
 * (neg_modelos) y no en el repositorio, porque el repositorio es público.
 */
import { z } from "zod";

export const RUTAS = { credito: "Un crédito", inversion: "La entrada de un inversionista" } as const;
export type Ruta = keyof typeof RUTAS;
export const IDS_RUTA = Object.keys(RUTAS) as [Ruta, ...Ruta[]];

export const TONOS = ["alerta", "atencion", "bien"] as const;
/** Al elegir las debilidades se busca una de cada tipo, en este orden. */
export const TIPOS = ["estructural", "transaccional", "financiera"] as const;
export type Tipo = (typeof TIPOS)[number];

/** Puntaje máximo de una opción. */
const MAXIMO = 4;
/** Hasta este puntaje, la respuesta se muestra como debilidad. */
const DEBIL = 1;

const texto = (max = 600) => z.string().trim().min(1).max(max);
const id = z.string().regex(/^[A-Za-z0-9_]{1,40}$/, "usa letras, números y guion bajo");
const puntos = z.number().min(0).max(100);
const distintos = (xs: { id: string }[]) => new Set(xs.map((x) => x.id)).size === xs.length;

const bloque = z.strictObject({
  id,
  nombre: texto(100),
  /** Peso dentro de la base. En el bloque de opcionalidad no se usa. */
  peso: z.number().positive().max(100),
  /** Cuánto más importan sus debilidades según lo que se negocia (1: igual). */
  relevancia: z.strictObject({ credito: z.number().positive().max(5), inversion: z.number().positive().max(5) }),
});

const pregunta = z.strictObject({
  id,
  bloque: id,
  tipo: z.enum(TIPOS),
  tema: texto(150),
  texto: texto(),
  peso: z.number().positive().max(100),
  opciones: z.array(z.strictObject({ texto: texto(), puntos: z.number().min(0).max(MAXIMO) })).min(2).max(10),
  /** Se muestran solo si la respuesta es débil. */
  senal: texto(),
  consecuencia: texto(),
  accion: texto(),
  accionDeFondo: texto(),
  evidencia: texto(),
});

export const modeloSchema = z
  .strictObject({
    introduccion: texto(1500),
    /** Hechos que no puntúan: se informan aparte y pueden bajar la confianza. */
    verificaciones: z
      .array(
        z.strictObject({
          id,
          pregunta: texto(),
          titulo: texto(150),
          texto: texto(),
          confianza: z.strictObject({ si: puntos, noSe: puntos, maximo: puntos }).optional(),
        }),
      )
      .max(20)
      .refine(distintos, "hay verificaciones con el mismo id"),
    bloques: z.array(bloque).min(2).max(10).refine(distintos, "hay bloques con el mismo id"),
    preguntas: z.array(pregunta).min(1).max(60).refine(distintos, "hay preguntas con el mismo id"),
    /** Bloque que se informa por separado. `peso`: qué porcentaje del índice aporta; con 0 queda fuera del cálculo. */
    opcionalidad: z.strictObject({ bloque: id, peso: z.number().min(0).max(99) }),
    /**
     * Peso de la solidez financiera dentro de la base, si se conoce. `desdeBalance`: ofrecer el puntaje del Índice de
     * solvencia; solo si ambos miden lo mismo.
     */
    solvencia: z.strictObject({ peso: z.number().positive().max(100), desdeBalance: z.boolean().default(false) }),
    /** De peor a mejor. `hasta` incluye el límite; el último llega a 100. */
    niveles: z
      .array(z.strictObject({ id, hasta: puntos, nombre: texto(60), descripcion: texto(), tono: z.enum(TONOS) }))
      .min(2)
      .max(10)
      .refine((n) => n.every((x, i) => i === 0 || x.hasta > n[i - 1].hasta) && n.at(-1)?.hasta === 100, "los niveles van de menor a mayor y el último llega a 100"),
    /** Parte en 100 y baja por lo que falta. */
    confianza: z.strictObject({
      sinSolvencia: z.strictObject({ resta: puntos, maximo: puntos }),
      unSoloPeriodo: puntos,
      noSe: z.strictObject({ resta: puntos, restaMaxima: puntos }),
      alta: puntos,
      media: puntos,
    }),
  })
  .refine((m) => m.preguntas.every((p) => m.bloques.some((b) => b.id === p.bloque)), { path: ["preguntas"], message: "una pregunta apunta a un bloque que no existe" })
  .refine((m) => m.bloques.every((b) => m.preguntas.some((p) => p.bloque === b.id)), { path: ["bloques"], message: "hay un bloque sin preguntas" })
  .refine((m) => m.bloques.some((b) => b.id === m.opcionalidad.bloque), { path: ["opcionalidad"], message: "apunta a un bloque que no existe" });
export type Modelo = z.infer<typeof modeloSchema>;

export const respuestasSchema = z.strictObject({
  verificaciones: z.record(z.string(), z.enum(["si", "no", "no_se"])).default({}),
  /** Posición de la opción elegida. */
  preguntas: z.record(z.string(), z.union([z.number().int().min(0), z.literal("no_se")])).default({}),
  /** Sin definir: falta responder. "sin_dato": sigue sin ella y el resultado es parcial. */
  solvencia: z.union([z.literal("sin_dato"), z.strictObject({ puntaje: puntos, periodos: z.union([z.literal(1), z.literal(2)]) })]).optional(),
});
export type Respuestas = z.infer<typeof respuestasSchema>;

/** Revisa que las respuestas calcen con el modelo; null si no. */
export function validarRespuestas(m: Modelo, crudo: unknown): Respuestas | null {
  const r = respuestasSchema.safeParse(crudo);
  if (!r.success) return null;
  const verificacionesOk = Object.keys(r.data.verificaciones).every((k) => m.verificaciones.some((v) => v.id === k));
  const preguntasOk = Object.entries(r.data.preguntas).every(([k, v]) => {
    const p = m.preguntas.find((x) => x.id === k);
    return p && (v === "no_se" || v < p.opciones.length);
  });
  return verificacionesOk && preguntasOk ? r.data : null;
}

/** Lo que necesita el navegador para preguntar. Sin puntajes, pesos ni textos del resultado. */
export function paraResponder(m: Modelo) {
  return {
    verificaciones: m.verificaciones.map((v) => ({ id: v.id, texto: v.pregunta })),
    bloques: m.bloques.map((b) => ({
      id: b.id,
      nombre: b.nombre,
      preguntas: m.preguntas.filter((p) => p.bloque === b.id).map((p) => ({ id: p.id, texto: p.texto, opciones: p.opciones.map((o) => o.texto) })),
    })),
  };
}
export type ParaResponder = ReturnType<typeof paraResponder>;

/** Cuántas respuestas faltan, contando la solidez financiera como una. */
export function pendientes(m: Modelo, r: Respuestas): number {
  return (
    m.verificaciones.filter((v) => !r.verificaciones[v.id]).length + m.preguntas.filter((p) => r.preguntas[p.id] === undefined).length + (r.solvencia === undefined ? 1 : 0)
  );
}

export interface Debilidad {
  tema: string;
  /** Respondieron "No sé": no hay una señal, falta el dato. */
  noSabe: boolean;
  senal: string;
  consecuencia: string;
  accion: string;
  accionDeFondo: string;
  evidencia: string;
}

export interface Resultado {
  /** 0 a 100, sin decimales. */
  indice: number;
  nivel: Modelo["niveles"][number];
  base: number;
  opcionalidad: { nombre: string; puntaje: number; peso: number };
  /** Lo que compone la base. */
  dimensiones: { nombre: string; puntaje: number }[];
  parcial: boolean;
  confianza: { puntaje: number; nivel: "Alta" | "Media" | "Baja" };
  condiciones: { titulo: string; texto: string }[];
  debilidades: Debilidad[];
}

export type Calculo =
  | { estado: "incompleto"; faltan: number }
  /** En algún bloque todo se respondió "No sé": no hay con qué calcularlo. */
  | { estado: "sin_datos"; bloques: string[] }
  | { estado: "listo"; resultado: Resultado };

export function calcularNegociabilidad(m: Modelo, r: Respuestas, ruta: Ruta): Calculo {
  const faltan = pendientes(m, r);
  if (faltan > 0) return { estado: "incompleto", faltan };

  const puntosDe = (p: Modelo["preguntas"][number]) => {
    const v = r.preguntas[p.id];
    return v === "no_se" ? null : p.opciones[v].puntos;
  };
  const porBloque = m.bloques.map((b) => {
    let suma = 0;
    let pesos = 0;
    for (const p of m.preguntas.filter((x) => x.bloque === b.id)) {
      const v = puntosDe(p);
      if (v === null) continue; // "No sé" no baja el puntaje: baja la confianza
      suma += (v / MAXIMO) * p.peso;
      pesos += p.peso;
    }
    return { ...b, puntaje: pesos ? (suma / pesos) * 100 : null };
  });
  const vacios = porBloque.filter((b) => b.puntaje === null);
  if (vacios.length) return { estado: "sin_datos", bloques: vacios.map((b) => b.nombre) };

  const opcional = porBloque.find((b) => b.id === m.opcionalidad.bloque)!;
  const solvencia = r.solvencia === "sin_dato" ? null : r.solvencia!;
  const dimensiones = [
    ...(solvencia ? [{ nombre: "Solidez financiera", puntaje: solvencia.puntaje, peso: m.solvencia.peso }] : []),
    ...porBloque.filter((b) => b !== opcional).map((b) => ({ nombre: b.nombre, puntaje: b.puntaje!, peso: b.peso })),
  ];
  const base = dimensiones.reduce((s, d) => s + d.puntaje * d.peso, 0) / dimensiones.reduce((s, d) => s + d.peso, 0);
  const parte = m.opcionalidad.peso / 100;
  const indice = Math.round(base * (1 - parte) + opcional.puntaje! * parte);

  return {
    estado: "listo",
    resultado: {
      indice,
      nivel: m.niveles.find((n) => indice <= n.hasta)!,
      base: Math.round(base),
      opcionalidad: { nombre: opcional.nombre, puntaje: Math.round(opcional.puntaje!), peso: m.opcionalidad.peso },
      dimensiones: dimensiones.map((d) => ({ nombre: d.nombre, puntaje: Math.round(d.puntaje) })),
      parcial: !solvencia,
      confianza: confianza(m, r),
      condiciones: m.verificaciones.filter((v) => r.verificaciones[v.id] === "si").map(({ titulo, texto }) => ({ titulo, texto })),
      debilidades: debilidades(m, ruta, puntosDe),
    },
  };
}

function confianza(m: Modelo, r: Respuestas): Resultado["confianza"] {
  const c = m.confianza;
  let puntaje = 100;
  let maximo = 100;
  if (r.solvencia === "sin_dato") {
    puntaje -= c.sinSolvencia.resta;
    maximo = c.sinSolvencia.maximo;
  } else if (r.solvencia?.periodos === 1) puntaje -= c.unSoloPeriodo;
  const noSabe = m.preguntas.filter((p) => r.preguntas[p.id] === "no_se").length;
  puntaje -= Math.min(c.noSe.restaMaxima, noSabe * c.noSe.resta);
  for (const v of m.verificaciones) {
    if (!v.confianza) continue;
    if (r.verificaciones[v.id] === "si") {
      puntaje -= v.confianza.si;
      maximo = Math.min(maximo, v.confianza.maximo);
    } else if (r.verificaciones[v.id] === "no_se") puntaje -= v.confianza.noSe;
  }
  puntaje = Math.round(Math.max(0, Math.min(maximo, puntaje)));
  return { puntaje, nivel: puntaje >= c.alta ? "Alta" : puntaje >= c.media ? "Media" : "Baja" };
}

/** Hasta tres respuestas débiles: primero una de cada tipo, y sin repetir bloque si hay de dónde elegir. */
function debilidades(m: Modelo, ruta: Ruta, puntosDe: (p: Modelo["preguntas"][number]) => number | null): Debilidad[] {
  const debiles = m.preguntas
    .map((p) => {
      const v = puntosDe(p);
      const relevancia = m.bloques.find((b) => b.id === p.bloque)!.relevancia[ruta];
      return { p, noSabe: v === null, puntos: v ?? 0, gravedad: (MAXIMO - (v ?? 0)) * p.peso * relevancia };
    })
    .filter((x) => x.puntos <= DEBIL)
    .sort((a, b) => b.gravedad - a.gravedad);
  const elegidas: typeof debiles = [];
  const agregar = (x: (typeof debiles)[number] | undefined) => {
    if (!x || elegidas.length === 3 || elegidas.includes(x)) return;
    if (debiles.length > 3 && elegidas.some((e) => e.p.bloque === x.p.bloque)) return;
    elegidas.push(x);
  };
  for (const t of TIPOS) agregar(debiles.find((x) => x.p.tipo === t));
  debiles.forEach(agregar);
  return elegidas.map(({ p, noSabe }) => ({ tema: p.tema, noSabe, senal: p.senal, consecuencia: p.consecuencia, accion: p.accion, accionDeFondo: p.accionDeFondo, evidencia: p.evidencia }));
}

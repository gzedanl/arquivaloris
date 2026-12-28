import { describe, expect, it } from "vitest";
import { MODELO_EJEMPLO as M } from "@/lib/negociabilidad/ejemplo";
import { calcularNegociabilidad, modeloSchema, paraResponder, validarRespuestas, type Modelo, type Respuestas } from "@/lib/negociabilidad/motor";

// Alternativas 100, caja 50, personas 0, solidez 80 (peso 2). Base (160 + 50 + 0) / 4 = 52,5; índice 76,25
const base: Respuestas = {
  verificaciones: { V1: "no", V2: "no" },
  preguntas: { A1: 4, A2: 4, B1: 2, B2: 2, C1: 0, C2: 0 },
  solvencia: { puntaje: 80, periodos: 2 },
};
const calcular = (r: Partial<Respuestas>, m: Modelo = M) => calcularNegociabilidad(m, { ...base, ...r }, "credito");
const listo = (r: Partial<Respuestas>, m?: Modelo) => {
  const c = calcular(r, m);
  if (c.estado !== "listo") throw new Error(c.estado);
  return c.resultado;
};
const preguntas = (p: Respuestas["preguntas"]) => ({ preguntas: { ...base.preguntas, ...p } });

describe("modelo", () => {
  it("el de ejemplo es válido y se rechazan los mal armados", () => {
    const vale = (c: object) => modeloSchema.safeParse({ ...M, ...c }).success;
    expect(vale({})).toBe(true);
    expect(vale({ preguntas: M.preguntas.slice(0, 4) })).toBe(false);
    expect(vale({ preguntas: [...M.preguntas, M.preguntas[0]] })).toBe(false);
    expect(vale({ preguntas: [...M.preguntas, { ...M.preguntas[0], id: "Z", bloque: "otro" }] })).toBe(false);
    expect(vale({ opcionalidad: { bloque: "otro", peso: 30 } })).toBe(false);
    expect(vale({ niveles: M.niveles.slice(0, 2) })).toBe(false);
  });

  it("al navegador no viajan puntajes, pesos ni textos del resultado", () => {
    expect(JSON.stringify(paraResponder(M))).not.toMatch(/puntos|peso|Señal|Acción|Consecuencia/);
  });
});

describe("cálculo", () => {
  it("combina la base y la opcionalidad con sus pesos", () => {
    expect(listo({})).toMatchObject({ indice: 76, base: 53, opcionalidad: { puntaje: 100 }, parcial: false, nivel: { id: "verde" }, confianza: { puntaje: 100, nivel: "Alta" } });
    expect(listo({}, { ...M, opcionalidad: { ...M.opcionalidad, peso: 0 } }).indice).toBe(53);
  });

  it("sin solidez financiera reparte la base entre lo demás y es parcial", () => {
    expect(listo({ solvencia: "sin_dato" })).toMatchObject({ base: 25, parcial: true, confianza: { puntaje: 60, nivel: "Media" } });
  });

  it("«No sé» no baja el puntaje, baja la confianza hasta un tope", () => {
    const r = listo(preguntas({ A1: "no_se" }));
    expect(r).toMatchObject({ indice: 76, confianza: { puntaje: 90 } });
    expect(listo(preguntas({ A1: "no_se", B1: "no_se", C1: "no_se" })).confianza.puntaje).toBe(80);
  });

  it("si en un bloque nadie sabe nada, no inventa un cero", () => {
    expect(calcular(preguntas({ B1: "no_se", B2: "no_se" }))).toEqual({ estado: "sin_datos", bloques: ["Caja (ejemplo)"] });
  });

  it("no calcula con respuestas pendientes", () => {
    expect(calcularNegociabilidad(M, { verificaciones: {}, preguntas: { A1: 0 } }, "credito")).toEqual({ estado: "incompleto", faltan: 8 });
  });

  it("las verificaciones no cambian el índice; algunas limitan la confianza", () => {
    const r = listo({ verificaciones: { V1: "si", V2: "si" } });
    expect(r).toMatchObject({ indice: 76, confianza: { puntaje: 70 } });
    expect(r.condiciones).toHaveLength(2);
    expect(listo({ verificaciones: { V1: "no_se", V2: "no_se" } })).toMatchObject({ condiciones: [], confianza: { puntaje: 95 } });
    expect(listo({ solvencia: { puntaje: 80, periodos: 1 } }).confianza.puntaje).toBe(90);
  });
});

describe("debilidades", () => {
  const temas = (r: ReturnType<typeof listo>) => r.debilidades.map((d) => d.tema.split(" ")[1]);
  it("muestra solo respuestas débiles", () => {
    expect(temas(listo({}))).toEqual(["C1", "C2"]);
    expect(listo(preguntas({ C1: 2, C2: 3 })).debilidades).toEqual([]);
  });
  it("con más de tres, elige una de cada tipo", () => {
    expect(temas(listo(preguntas({ A1: 1, A2: 0, B1: 1, B2: 1 })))).toEqual(["C1", "A2", "B1"]);
  });
  it("lo que no se sabe cuenta como débil y queda marcado", () => {
    const r = listo(preguntas({ B1: "no_se", C1: 4, C2: 4 }));
    expect(r.debilidades).toMatchObject([{ noSabe: true }]);
  });
  it("la relevancia depende de lo que se negocia", () => {
    const m: Modelo = {
      ...M,
      bloques: M.bloques.map((b) => (b.id === "personas" ? { ...b, relevancia: { credito: 1, inversion: 2 } } : b)),
      preguntas: M.preguntas.map((p) => ({ ...p, tipo: "financiera" as const })),
    };
    const primera = (ruta: "credito" | "inversion") => {
      const c = calcularNegociabilidad(m, { ...base, ...preguntas({ B1: 0, B2: 4, C1: 1, C2: 4 }) }, ruta);
      return c.estado === "listo" && c.resultado.debilidades[0].tema.split(" ")[1];
    };
    expect([primera("credito"), primera("inversion")]).toEqual(["B1", "C1"]);
  });
});

describe("respuestas", () => {
  it("se rechazan las que no calzan con el modelo", () => {
    expect(validarRespuestas(M, base)).toEqual(base);
    expect(validarRespuestas(M, {})).toEqual({ verificaciones: {}, preguntas: {} });
    for (const mala of [preguntas({ A1: 5 }), preguntas({ X: 1 }), { verificaciones: { X: "si" } }, { solvencia: { puntaje: 101, periodos: 2 } }, { otra: 1 }])
      expect(validarRespuestas(M, { ...base, ...mala })).toBeNull();
  });
});

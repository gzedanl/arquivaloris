import { describe, expect, it } from "vitest";
import { PREGUNTAS } from "@/lib/diagnostico/preguntas";
import { CONFIG_POR_DEFECTO, calcularResultado, normalizarConfig, respuestasSchema } from "@/lib/diagnostico/puntaje";

const todas = (n: number) => Object.fromEntries(PREGUNTAS.map((p) => [p.id, n]));

describe("motor de puntaje", () => {
  it("reproduce el ejemplo de la propuesta: D1=4, D2=2, D3=3 da Dato 3,0", () => {
    const r = calcularResultado({ ventas: "mediana", puntos: { ...todas(3), D1: 4, D2: 2, D3: 3 } });
    expect(r.indices.dato).toBe(3);
  });

  it("un promedio de 3,0 da 50 puntos; 1 da 0 y 5 da 100", () => {
    expect(calcularResultado({ ventas: "mediana", puntos: todas(3) }).puntajes).toEqual({ financiable: 50, operable: 50 });
    expect(calcularResultado({ ventas: "mediana", puntos: todas(1) }).puntajes).toEqual({ financiable: 0, operable: 0 });
    expect(calcularResultado({ ventas: "mediana", puntos: todas(5) }).puntajes).toEqual({ financiable: 100, operable: 100 });
  });

  it("las brechas son las preguntas con 1 o 2 puntos, de menor a mayor", () => {
    const r = calcularResultado({ ventas: "mediana", puntos: { ...todas(4), C2: 2, K1: 1, E2: 2 } });
    expect(r.brechas.map((b) => b.preguntaId)).toEqual(["K1", "E2", "C2"]);
  });

  it("recomienda Margen y Caja cuando Dato y Caja quedan bajo 3, y Ley 21.719 cuando Control queda bajo 3", () => {
    const r = calcularResultado({ ventas: "mediana", puntos: { ...todas(4), K1: 2, K2: 2, K3: 2, D1: 2, D2: 2, D3: 2, C1: 1, C2: 2 } });
    expect(r.recomendaciones.map((x) => x.id)).toEqual(["margen_y_caja", "ley_21719"]);
  });

  it("empresa sólida recibe la revisión del informe y no queda calificada", () => {
    const r = calcularResultado({ ventas: "mediana", puntos: todas(5) });
    expect(r.recomendaciones.map((x) => x.id)).toEqual(["revision_informe"]);
    expect(r.calificado).toBe(false);
  });

  it("califica por tamaño y puntaje", () => {
    expect(calcularResultado({ ventas: "mediana", puntos: todas(2) }).calificado).toBe(true);
    expect(calcularResultado({ ventas: "micro", puntos: todas(2) }).calificado).toBe(false);
  });

  it("los pesos cambian el puntaje", () => {
    const puntos = { ...todas(3), K1: 5, K2: 1, K3: 1 };
    const base = calcularResultado({ ventas: "mediana", puntos });
    const cfg = { ...CONFIG_POR_DEFECTO, pesosPreguntas: { ...CONFIG_POR_DEFECTO.pesosPreguntas, K1: 3 } };
    const conPeso = calcularResultado({ ventas: "mediana", puntos }, cfg);
    expect(conPeso.indices.caja).toBeGreaterThan(base.indices.caja);
  });

  it("normaliza configuración inválida o incompleta", () => {
    expect(normalizarConfig({ nada: 1 })).toEqual(CONFIG_POR_DEFECTO);
    const parcial = normalizarConfig({ pesosPreguntas: { K1: 2 }, pesosPilares: {}, reglas: { umbralPilarDebil: 2.5, umbralCalificado: 60, tramosObjetivo: [] } });
    expect(parcial.pesosPreguntas.K1).toBe(2);
    expect(parcial.pesosPreguntas.C2).toBe(1);
  });

  it("valida respuestas incompletas o con preguntas desconocidas", () => {
    const base = { rubro: "Otro", ventas: "mediana", clientes: "20-100" };
    expect(respuestasSchema.safeParse({ ...base, puntos: todas(3) }).success).toBe(true);
    expect(respuestasSchema.safeParse({ ...base, puntos: { K1: 3 } }).success).toBe(false);
    expect(respuestasSchema.safeParse({ ...base, puntos: { ...todas(3), X9: 3 } }).success).toBe(false);
    expect(respuestasSchema.safeParse({ ...base, puntos: { ...todas(3), K1: 7 } }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { formatoMonto, leerMonto } from "@/lib/montos";
import { MODELO_EJEMPLO as M } from "@/lib/solvencia/ejemplo";
import { calcularSolvencia, cifrasSchema, modeloSchema, tendencia, type Cifras } from "@/lib/solvencia/motor";

// Empresa ficticia. Razones: EBITDA 15%, patrimonio 50%, liquidez 2, prueba ácida 1,2, ventas 1,5
const base: Cifras = { ventas: 1500, ebitda: 150, ebitdaAnterior: 100, activos: 1000, activosCorrientes: 500, inventario: 200, pasivosCorrientes: 250, patrimonio: 500 };
const con = (c: Partial<Cifras>) => calcularSolvencia(M, { ...base, ...c });
const puntosDe = (r: ReturnType<typeof con>, id: string) => r.indicadores.find((i) => i.id === id)!.puntos;

describe("modelo", () => {
  it("el de ejemplo es válido y se rechazan los mal armados", () => {
    expect(modeloSchema.safeParse(M).success).toBe(true);
    const razon = M.indicadores.ventas_activos;
    const conTramos = (tramos: unknown) => modeloSchema.safeParse({ ...M, indicadores: { ...M.indicadores, ventas_activos: { ...razon, tramos } } }).success;
    expect(conTramos([{ hasta: 5, puntos: 1 }, { hasta: 2, puntos: 1 }, { hasta: null, puntos: 1 }])).toBe(false);
    expect(conTramos([{ hasta: 5, puntos: 1 }])).toBe(false);
    expect(modeloSchema.safeParse({ ...M, niveles: M.niveles.slice(0, 2) }).success).toBe(false);
    expect(modeloSchema.safeParse({ ...M, alertas: [{ ...M.alertas[0], nivelMaximo: "otro" }] }).success).toBe(false);
  });
});

describe("cálculo", () => {
  it("pondera los puntos de cada indicador", () => {
    // Cinco razones con 50 puntos y peso 1, y la tendencia con 100 y peso 5: (250 + 500) / 10
    expect(con({})).toMatchObject({ puntaje: 75, nivel: { id: "verde" }, nivelSinAlertas: null, alertas: [] });
  });

  it("respeta si el límite de un tramo está incluido", () => {
    expect(puntosDe(con({ ebitda: 300 }), "ebitda_activos")).toBe(50);
    expect(puntosDe(con({ ebitda: 301 }), "ebitda_activos")).toBe(100);
    expect(puntosDe(con({ ebitda: 0 }), "ebitda_activos")).toBe(50);
  });

  it("una alerta limita el nivel aunque el puntaje sea alto", () => {
    const r = con({ pasivosCorrientes: 500.1 });
    expect(r).toMatchObject({ puntaje: 75, nivel: { id: "amarillo" }, nivelSinAlertas: { id: "verde" } });
    expect(r.alertas).toHaveLength(1);
    // Si el puntaje ya daba un nivel más bajo, la alerta no lo sube
    expect(con({ pasivosCorrientes: 500.1, ebitda: -10, patrimonio: 0 })).toMatchObject({ nivel: { id: "rojo" }, nivelSinAlertas: null });
  });

  it("no tener deudas de corto plazo es lo mejor en liquidez, no lo peor", () => {
    const r = con({ pasivosCorrientes: 0 });
    expect([puntosDe(r, "liquidez"), puntosDe(r, "prueba_acida")]).toEqual([100, 100]);
    expect(r.alertas).toHaveLength(0);
    expect(r.puntaje).toBeGreaterThan(con({}).puntaje);
  });

  it("no entrega los pesos del modelo", () => {
    expect(JSON.stringify(con({}))).not.toContain("peso");
  });

  it("compara el EBITDA con el año anterior", () => {
    const t = (antes: number | null, hoy: number) => tendencia({ ebitda: hoy, ebitdaAnterior: antes });
    expect([t(10, 10), t(10, 9), t(10, 0), t(10, -1)]).toEqual(["crece", "cae", "pasa_a_negativo", "pasa_a_negativo"]);
    expect([t(-10, 5), t(-10, -5), t(-10, 0), t(-10, -10)]).toEqual(["recupera", "mejora_negativo", "mejora_negativo", "empeora_negativo"]);
    expect([t(null, 5), t(0, 5)]).toEqual(["sin_comparacion", "sin_comparacion"]);
  });
});

describe("cifras", () => {
  const vale = (c: Partial<Record<keyof Cifras, unknown>>) => cifrasSchema.safeParse({ ...base, ...c }).success;
  it("acepta pérdidas, patrimonio negativo y sin año anterior", () => {
    expect(vale({ ebitda: -50, ebitdaAnterior: null })).toBe(true);
    expect(vale({ patrimonio: -200 })).toBe(true);
  });
  it("rechaza lo que no cuadra", () => {
    expect(vale({ activos: 0 })).toBe(false);
    expect(vale({ activosCorrientes: 1001 })).toBe(false);
    expect(vale({ inventario: 501 })).toBe(false);
    expect(vale({ patrimonio: 1001 })).toBe(false);
    expect(vale({ pasivosCorrientes: 600 })).toBe(false);
    expect(vale({ ventas: null })).toBe(false);
  });
});

describe("montos escritos a la chilena", () => {
  it("lee miles, decimales y negativos, y no adivina", () => {
    expect(["1.234.567", "1234567", "12,5", "-300", "$ 1.000", "−5"].map(leerMonto)).toEqual([1234567, 1234567, 12.5, -300, 1000, -5]);
    expect(["", "12.5", "1,234,567", "1.23.456", "abc", "1e5"].map(leerMonto)).toEqual([null, null, null, null, null, null]);
  });
  it("lo que muestra se puede volver a leer", () => {
    for (const n of [0, 1234, 1234567.25, -9876.5]) expect(leerMonto(formatoMonto(n))).toBe(n);
  });
});

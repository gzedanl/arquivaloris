import { describe, expect, it } from "vitest";
import { simularCapital, simularDeuda, valorPorMultiplo } from "@/lib/capital/simulador";

describe("crédito", () => {
  const base = { monto: 1_000_000, tasa: 8, anios: 5, pagosPorAnio: 12, tipo: "cuota" } as const;

  it("calcula la cuota fija y el costo de subir la tasa", () => {
    const r = simularDeuda(base)!;
    expect(r.map((e) => e.tasa)).toEqual([8, 8.5, 9, 10]);
    expect(r[0].pago).toBeCloseTo(20276.39, 1);
    expect(r[0].diferencia).toBe(0);
    expect(r[2].diferencia).toBeCloseTo(28917, -1);
  });

  it("con el capital al final solo se pagan intereses", () => {
    const r = simularDeuda({ ...base, pagosPorAnio: 1, tipo: "vencimiento" })!;
    expect(r[0].pago).toBeCloseTo(80_000);
    expect(r[0].intereses).toBeCloseTo(400_000);
    expect(r[2].diferencia).toBeCloseTo(50_000);
  });

  it("acepta tasa cero y rechaza lo que no se puede calcular", () => {
    expect(simularDeuda({ ...base, tasa: 0 })![0].intereses).toBeCloseTo(0);
    expect(simularDeuda({ ...base, anios: 2.5, pagosPorAnio: 2 })).not.toBeNull();
    for (const mal of [{ monto: 0 }, { tasa: -1 }, { anios: 0 }, { anios: 51 }, { anios: 2.5, pagosPorAnio: 1 }, { monto: NaN }]) expect(simularDeuda({ ...base, ...mal })).toBeNull();
  });
});

describe("aumento de capital", () => {
  it("compara lo que piden con lo que corresponde al aporte", () => {
    const r = simularCapital({ valorPrevio: 4000, aporte: 1000, participacion: 25 })!;
    expect(r).toMatchObject({ valorPosterior: 5000, justa: 20, diferencia: 5, valorPunto: 50, valorPrevioImplicito: 3000, situacion: "pide_mas" });
    expect(r.valorDiferencia).toBeCloseTo(250);
    expect(simularCapital({ valorPrevio: 4000, aporte: 1000, participacion: 20.2 })!.situacion).toBe("alineada");
    expect(simularCapital({ valorPrevio: 4000, aporte: 1000, participacion: 15 })!.situacion).toBe("pide_menos");
  });

  it("no calcula con un valor de cero o menos", () => {
    expect(valorPorMultiplo(100, 5, 600)).toBe(-100);
    expect(simularCapital({ valorPrevio: -100, aporte: 1000, participacion: 20 })).toBeNull();
    expect(simularCapital({ valorPrevio: 100, aporte: 1000, participacion: 100 })).toBeNull();
  });
});

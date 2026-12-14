import { describe, expect, it } from "vitest";
import { calcularSemaforo, formatoMonto, resumirRonda } from "@/lib/sala/calculos";

describe("semáforo de preparación", () => {
  it("cuenta solo lo aprobado y excluye lo que no aplica", () => {
    const s = calcularSemaforo(
      [
        { pilar: "caja", estado: "aprobado" },
        { pilar: "caja", estado: "entregado" },
        { pilar: "caja", estado: "no_aplica" },
        { pilar: "riesgo", estado: "aprobado" },
        { pilar: "evidencia", estado: "pendiente" },
      ],
      80,
    );
    const caja = s.pilares.find((p) => p.pilar === "caja")!;
    expect(caja).toMatchObject({ total: 2, aprobados: 1, entregados: 1, porcentaje: 50, color: "amarillo" });
    expect(s.pilares.find((p) => p.pilar === "riesgo")!.color).toBe("verde");
    expect(s.pilares.find((p) => p.pilar === "evidencia")!.color).toBe("rojo");
    expect(s.porcentajeTotal).toBe(50);
    expect(s.listaParaAbrir).toBe(false);
  });

  it("está lista para abrir cuando todos los pilares alcanzan el umbral", () => {
    const s = calcularSemaforo([
      { pilar: "caja", estado: "aprobado" },
      { pilar: "riesgo", estado: "aprobado" },
      { pilar: "evidencia", estado: "no_aplica" },
    ]);
    expect(s.listaParaAbrir).toBe(true);
  });
});

describe("ronda", () => {
  it("calcula el fee sobre lo cerrado y desglosa por origen", () => {
    const r = resumirRonda(
      [
        { etapa: "cierre", origen: "consultora", montoComprometido: 25, montoCerrado: 30 },
        { etapa: "cierre", origen: "cliente", montoComprometido: 10, montoCerrado: null },
        { etapa: "oferta", origen: "consultora", montoComprometido: 50, montoCerrado: null },
        { etapa: "reunion", origen: "otro", montoComprometido: 99, montoCerrado: null },
      ],
      200,
      7,
    );
    expect(r.cerrado).toBe(40);
    expect(r.comprometido).toBe(90);
    expect(r.fee).toBe(2.8);
    expect(r.avanceMeta).toBe(20);
    expect(r.cerradoPorOrigen).toEqual({ consultora: 30, cliente: 10, otro: 0 });
    expect(r.porEtapa.reunion).toBe(1);
  });

  it("formatea montos por moneda", () => {
    expect(formatoMonto(60000000, "CLP")).toBe("$60.000.000");
    expect(formatoMonto(1500.5, "UF")).toBe("1.500,5 UF");
    expect(formatoMonto(null, "CLP")).toBe("—");
  });
});

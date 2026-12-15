import { describe, expect, it } from "vitest";
import { calcularSemaforo, describirTerminos, formatoMonto, resumirRonda } from "@/lib/sala/calculos";
import { CHECKLIST_EN_MARCHA, documentosFijos, plantillaChecklist } from "@/lib/sala/plantilla";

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

describe("fee mínimo y términos", () => {
  const cierre = (monto: number) => ({ etapa: "cierre" as const, origen: "consultora" as const, montoComprometido: null, montoCerrado: monto });

  it("usa el mínimo cuando el porcentaje da menos, y solo si se cerró algo", () => {
    expect(resumirRonda([cierre(10_000_000)], null, 7, 2_000_000)).toMatchObject({ fee: 2_000_000, aplicaMinimo: true });
    expect(resumirRonda([cierre(50_000_000)], null, 7, 2_000_000)).toMatchObject({ fee: 3_500_000, aplicaMinimo: false });
    expect(resumirRonda([], null, 7, 2_000_000)).toMatchObject({ fee: 0, aplicaMinimo: false });
    expect(resumirRonda([cierre(10_000_000)], null, 7)).toMatchObject({ fee: 700_000, aplicaMinimo: false, feeMinimo: null });
  });

  it("describe solo los términos definidos", () => {
    expect(
      describirTerminos({ instrumento: "nota_convertible", valorizacionPre: null, tope: 500_000_000, descuentoPct: 20, ticketMinimo: null }, "CLP"),
    ).toEqual([
      { etiqueta: "Instrumento", valor: "Nota convertible" },
      { etiqueta: "Tope de valorización", valor: "$500.000.000" },
      { etiqueta: "Descuento", valor: "20%" },
    ]);
    expect(describirTerminos({ instrumento: null, valorizacionPre: null, tope: null, descuentoPct: null, ticketMinimo: null }, "UF")).toEqual([]);
  });
});

describe("plantillas por tipo de sala", () => {
  it("la startup no pide historia financiera y su informe es una tesis de inversión", () => {
    const titulos = plantillaChecklist("startup").map((i) => i.titulo.toLowerCase());
    expect(titulos.some((t) => t.includes("estados financieros") || t.includes("f22") || t.includes("formularios 29"))).toBe(false);
    expect(titulos.some((t) => t.includes("runway"))).toBe(true);
    for (const p of ["caja", "riesgo", "evidencia"]) expect(plantillaChecklist("startup").some((i) => i.pilar === p)).toBe(true);
    expect(documentosFijos("startup").valorizacion.nombre).toBe("Tesis de inversión y valorización");
    expect(documentosFijos("en_marcha").valorizacion.nombre).toBe("Informe de Valorización Defendible");
    expect(plantillaChecklist("en_marcha")).toBe(CHECKLIST_EN_MARCHA);
  });
});

import { describe, expect, it } from "vitest";
import { agruparTareas, columnasPipeline, horaChileAIso, hoyChile, plazoTarea, resumenPipeline, sumarDias } from "@/lib/erp/pipeline";
import type { FilaPipeline } from "@/lib/erp/tipos";

const fila = (p: Partial<FilaPipeline>): FilaPipeline => ({
  empresaId: Math.random().toString(),
  nombre: "X",
  rubro: null,
  estado: "nuevo",
  calificado: false,
  origen: null,
  responsable: null,
  valorEstimadoUf: null,
  servicioInteres: null,
  contacto: null,
  puntajeMenor: null,
  creadaAt: "2026-12-01T00:00:00Z",
  ...p,
});

describe("fechas de Chile", () => {
  it("hoy en Chile cambia a medianoche de Santiago, no de UTC", () => {
    expect(hoyChile(new Date("2026-12-15T02:00:00Z"))).toBe("2026-12-14"); // 23:00 del 14 en verano (UTC−3)
    expect(hoyChile(new Date("2026-12-15T03:30:00Z"))).toBe("2026-12-15");
  });
  it("convierte la hora local a UTC en verano e invierno", () => {
    expect(horaChileAIso("2026-12-15T10:00")).toBe("2026-12-15T13:00:00.000Z"); // UTC−3
    expect(horaChileAIso("2026-07-15T10:00")).toBe("2026-07-15T14:00:00.000Z"); // UTC−4
  });
  it("suma días cruzando meses", () => {
    expect(sumarDias("2026-12-28", 7)).toBe("2027-01-04");
  });
});

describe("plazos de tareas", () => {
  const hoy = "2026-12-14";
  it("clasifica vencidas, hoy, semana, después y hechas", () => {
    expect(plazoTarea({ vence: "2026-12-13", hechaAt: null }, hoy)).toBe("vencida");
    expect(plazoTarea({ vence: hoy, hechaAt: null }, hoy)).toBe("hoy");
    expect(plazoTarea({ vence: "2026-12-21", hechaAt: null }, hoy)).toBe("semana");
    expect(plazoTarea({ vence: "2026-12-22", hechaAt: null }, hoy)).toBe("despues");
    expect(plazoTarea({ vence: "2026-12-01", hechaAt: "2026-12-02" }, hoy)).toBe("hecha");
  });
  it("ordena cada grupo por fecha de vencimiento", () => {
    const g = agruparTareas([{ vence: "2026-12-12", hechaAt: null }, { vence: "2026-12-10", hechaAt: null }], hoy);
    expect(g.vencida.map((t) => t.vence)).toEqual(["2026-12-10", "2026-12-12"]);
  });
});

describe("pipeline", () => {
  const filas = [
    fila({ estado: "propuesta", valorEstimadoUf: 400, responsable: { id: "a", nombre: "A" } }),
    fila({ estado: "reunion", valorEstimadoUf: 200 }),
    fila({ estado: "nuevo", calificado: true }),
    fila({ estado: "nuevo", valorEstimadoUf: 1000 }),
    fila({ estado: "cliente", valorEstimadoUf: 300 }),
    fila({ estado: "descartado", valorEstimadoUf: 999 }),
  ];
  it("suma el valor abierto y el ponderado por etapa, sin clientes ni descartados", () => {
    const r = resumenPipeline(filas);
    expect(r.abiertas).toBe(4);
    expect(r.abiertoUf).toBe(1600);
    expect(r.ponderadoUf).toBeCloseTo(400 * 0.5 + 200 * 0.25 + 1000 * 0.05);
    expect(r.sinResponsable).toBe(3);
    expect(r.sinValor).toBe(1);
    expect(r.clientes).toBe(1);
  });
  it("pone primero a los calificados y luego a los de mayor valor", () => {
    const nuevo = columnasPipeline(filas).find((c) => c.estado === "nuevo")!;
    expect(nuevo.filas.map((f) => f.calificado)).toEqual([true, false]);
    expect(nuevo.totalUf).toBe(1000);
  });
});

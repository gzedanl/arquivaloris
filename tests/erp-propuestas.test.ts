import { describe, expect, it } from "vitest";
import {
  CONFIG_COTIZADOR_DEFECTO as CFG,
  cotizar,
  estadoVisible,
  itemSchema,
  normalizarConfigCotizador,
  plantillaServicio,
  precioItem,
  totalesPropuesta,
  type EntradaCotizador,
} from "@/lib/erp/propuestas";

const entrada = (p: Partial<EntradaCotizador> = {}): EntradaCotizador => ({
  horas: { socio: 10, senior: 20, analista: 40 },
  valorAnualUf: 0,
  contexto: { competencia: "media", urgencia: "media", relacion: "nuevo" },
  ...p,
});

describe("totales de una propuesta", () => {
  it("suma únicos y mensualidades por sus meses; el éxito va aparte", () => {
    const t = totalesPropuesta([
      { descripcion: "a", modalidad: "unico", montoUf: 100, meses: null, pctExito: null },
      { descripcion: "b", modalidad: "mensual", montoUf: 30, meses: 6, pctExito: null },
      { descripcion: "c", modalidad: "exito", montoUf: null, meses: null, pctExito: 7 },
    ]);
    expect(t).toEqual({ unicoUf: 100, mensualUf: 30, meses: 6, contratoUf: 280, exitoPct: [7] });
  });
  it("describe el precio de cada modalidad", () => {
    expect(precioItem({ descripcion: "", modalidad: "mensual", montoUf: 30, meses: 1, pctExito: null })).toBe("30 UF al mes × 1 mes");
    expect(precioItem({ descripcion: "", modalidad: "exito", montoUf: null, meses: null, pctExito: 7 })).toBe("7% del capital levantado");
  });
  it("exige monto, meses o % según la modalidad", () => {
    expect(itemSchema.safeParse({ descripcion: "x", modalidad: "mensual", montoUf: 10, meses: null, pctExito: null }).success).toBe(false);
    expect(itemSchema.safeParse({ descripcion: "x", modalidad: "exito", montoUf: null, meses: null, pctExito: 7 }).success).toBe(true);
  });
});

describe("cotizador", () => {
  // costo = 10×2,5 + 20×1,5 + 40×0,8 = 87 UF
  it("sin valor para el cliente sugiere el precio del margen objetivo", () => {
    const r = cotizar(entrada(), CFG);
    expect(r.costoUf).toBeCloseTo(87);
    expect(r.pisoUf).toBeCloseTo(130.5);
    expect(r.objetivoUf).toBeCloseTo(174);
    expect(r.fuente).toBe("costo");
    expect(r.sugeridoUf).toBeCloseTo(174);
    expect(r.semaforo).toBe("verde");
  });
  it("con valor, se para entre piso y techo según el contexto", () => {
    // techo = 20% de 2.000 = 400; posición 0,5 − 0,1 (cliente nuevo) = 0,4
    const r = cotizar(entrada({ valorAnualUf: 2000 }), CFG);
    expect(r.techoUf).toBe(400);
    expect(r.posicion).toBeCloseTo(0.4);
    expect(r.sugeridoUf).toBeCloseTo(130.5 + 0.4 * (400 - 130.5));
    const urgente = cotizar(entrada({ valorAnualUf: 2000, contexto: { competencia: "baja", urgencia: "alta", relacion: "recurrente" } }), CFG);
    expect(urgente.posicion).toBe(0.95);
    expect(urgente.sugeridoUf).toBeGreaterThan(r.sugeridoUf);
  });
  it("si el valor no cubre el piso, sugiere el piso y avisa", () => {
    const r = cotizar(entrada({ valorAnualUf: 100 }), CFG);
    expect(r.fuente).toBe("piso");
    expect(r.sugeridoUf).toBeCloseTo(130.5);
    expect(r.alertas.length).toBe(1);
  });
  it("completa la configuración guardada con los valores por defecto", () => {
    const c = normalizarConfigCotizador({ costoHoraUf: { socio: 3 }, feeExitoPct: 5 });
    expect(c.costoHoraUf).toEqual({ socio: 3, senior: 1.5, analista: 0.8 });
    expect(c.feeExitoPct).toBe(5);
    expect(normalizarConfigCotizador("basura")).toEqual(CFG);
  });
});

describe("plantillas y estados", () => {
  it("la sala trae el fee de éxito configurado", () => {
    const p = plantillaServicio("sala", { ...CFG, feeExitoPct: 7 });
    expect(p.items.find((i) => i.modalidad === "exito")?.pctExito).toBe(7);
  });
  it("una enviada vencida se muestra como vencida", () => {
    expect(estadoVisible({ estado: "enviada", validaHasta: "2026-12-01" }, "2026-12-14")).toBe("vencida");
    expect(estadoVisible({ estado: "enviada", validaHasta: "2026-12-14" }, "2026-12-14")).toBe("enviada");
    expect(estadoVisible({ estado: "aceptada", validaHasta: "2026-12-01" }, "2026-12-14")).toBe("aceptada");
  });
});

import { describe, expect, it } from "vitest";
import {
  calcular,
  calcularSaas,
  CONFIG_CALCULADORA_DEFECTO,
  entradaDeProducto,
  escenarios,
  leerNumero,
  margenDePrecio,
  normalizarConfigCalculadora,
  precioPorMargen,
  semaforoMargen,
  type EntradaCalculo,
} from "@/lib/erp/calculadora";

// Montos ficticios.
const entrada = (p: Partial<EntradaCalculo> = {}): EntradaCalculo => ({
  tarifaUfHora: 1,
  horas: 100,
  otrosUf: 0,
  mensualUf: 0,
  horasPropias: 0,
  costoHoraPropiaUf: 2,
  margenPct: 50,
  ...p,
});
const CFG = { ivaPct: 19, ivaCredito: true };

describe("calculadora de precios", () => {
  it("con IVA como crédito fiscal, el costo es el neto y el precio sale del margen", () => {
    const r = calcular(entrada(), CFG);
    expect(r.desarrolloNetoUf).toBe(100);
    expect(r.ivaDesarrolloUf).toBeCloseTo(19);
    expect(r.pagoProveedorUf).toBeCloseTo(119);
    expect(r.costoUf).toBe(100);
    expect(r.precioNetoUf).toBeCloseTo(200);
    expect(r.precioConIvaUf).toBeCloseTo(238);
    expect(r.gananciaUf).toBeCloseTo(100);
    expect(r.recargo).toBeCloseTo(2);
    expect(r.mensual).toBeNull();
  });
  it("sin crédito fiscal, el IVA del proveedor se suma al costo", () => {
    const r = calcular(entrada(), { ivaPct: 19, ivaCredito: false });
    expect(r.costoUf).toBeCloseTo(119);
    expect(r.precioNetoUf).toBeCloseTo(238);
  });
  it("suma otros cobros, horas propias y calcula la mensualidad con el mismo margen", () => {
    const r = calcular(entrada({ otrosUf: 10, horasPropias: 5, mensualUf: 3, margenPct: 40 }), CFG);
    expect(r.costoProveedorUf).toBe(110);
    expect(r.costoPropioUf).toBe(10);
    expect(r.costoUf).toBe(120);
    expect(r.precioNetoUf).toBeCloseTo(200);
    expect(r.mensual?.precioNetoUf).toBeCloseTo(5);
    expect(r.mensual?.gananciaUf).toBeCloseTo(2);
  });
  it("acota el margen y no acepta valores negativos", () => {
    expect(precioPorMargen(100, 120)).toBeCloseTo(2000);
    const r = calcular(entrada({ horas: -5, margenPct: -10 }), CFG);
    expect(r.costoUf).toBe(0);
    expect(r.margenPct).toBe(0);
  });
  it("margen de un precio dado y escenarios", () => {
    expect(margenDePrecio(100, 125)).toBeCloseTo(20);
    expect(margenDePrecio(100, 0)).toBeNull();
    const e = escenarios(60, [50, 70]);
    expect(e.map((x) => Math.round(x.precioUf))).toEqual([120, 200]);
  });
  it("semáforo: rojo bajo el mínimo, amarillo bajo el objetivo, verde desde el objetivo", () => {
    expect(semaforoMargen(20, 50, 30)).toBe("rojo");
    expect(semaforoMargen(40, 50, 30)).toBe("amarillo");
    expect(semaforoMargen(50, 50, 30)).toBe("verde");
    expect(semaforoMargen(null, 50, 30)).toBe("rojo");
  });
  it("lee números con coma o punto decimal", () => {
    expect(leerNumero("0,4")).toBe(0.4);
    expect(leerNumero("0.4")).toBe(0.4);
    expect(leerNumero("1.234,5")).toBe(1234.5);
    expect(leerNumero("39.000.000")).toBe(39000000);
    expect(leerNumero("")).toBeNull();
    expect(leerNumero("abc")).toBeNull();
  });
  it("normaliza la configuración guardada y descarta productos inválidos", () => {
    expect(normalizarConfigCalculadora(undefined)).toEqual(CONFIG_CALCULADORA_DEFECTO);
    const c = normalizarConfigCalculadora({
      ivaPct: "x",
      ivaCredito: false,
      productos: [
        { id: "a", nombre: "A", descripcion: "", tarifaUfHora: 1, horas: 10, otrosUf: 0, mensualUf: 0, margenPct: 50 },
        { id: "b", nombre: "", tarifaUfHora: -1 },
      ],
    });
    expect(c.ivaPct).toBe(19);
    expect(c.ivaCredito).toBe(false);
    expect(c.productos.map((p) => p.id)).toEqual(["a"]);
    expect(entradaDeProducto(c.productos[0], 2).costoHoraPropiaUf).toBe(2);
  });
});

describe("venta como SaaS", () => {
  it("reparte el desarrollo entre clientes, cobra una parte al activar y el resto en la mensualidad", () => {
    // Desarrollo 100, mensual del proveedor 1, margen 50%.
    const r = calcular(entrada({ mensualUf: 1 }), CFG);
    const s = calcularSaas(r, { clientes: 2, meses: 10, activacionPct: 20 }, 19);
    expect(s.desarrolloPorClienteUf).toBe(50);
    expect(s.activacion.costoUf).toBeCloseTo(10);
    expect(s.activacion.precioNetoUf).toBeCloseTo(20);
    expect(s.mensualidad.amortizacionUf).toBeCloseTo(4);
    expect(s.mensualidad.costoUf).toBeCloseTo(5);
    expect(s.mensualidad.precioNetoUf).toBeCloseTo(10);
    expect(s.mensualidad.precioConIvaUf).toBeCloseTo(11.9);
    expect(s.mensualidadDespuesUf).toBeCloseTo(2);
    expect(s.contratoPorClienteUf).toBeCloseTo(120);
    expect(s.ingresoTotalUf).toBeCloseTo(240);
    // Costo total: 100 de desarrollo + 1 × 10 meses × 2 clientes = 120.
    expect(s.gananciaTotalUf).toBeCloseTo(120);
  });
  it("sin activación todo se recupera en la mensualidad, y acota clientes y meses a 1 como mínimo", () => {
    const r = calcular(entrada(), CFG);
    const s = calcularSaas(r, { clientes: 0, meses: 0, activacionPct: 0 }, 19);
    expect(s.clientes).toBe(1);
    expect(s.meses).toBe(1);
    expect(s.activacion.precioNetoUf).toBe(0);
    expect(s.mensualidad.precioNetoUf).toBeCloseTo(200);
  });
});

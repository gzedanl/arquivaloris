import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/erp/liquidaciones";
import { calcularSupuesto, datosSupuestoSchema, INGRESO_BASE, SIN_ASIGNAR, supuestoDeEncargo, type DatosSupuesto, type Gasto, type Ingreso } from "@/lib/erp/supuestos";

const ingreso = (d: Partial<Ingreso> = {}): Ingreso => ({ ...INGRESO_BASE, id: "i", nombre: "Ingreso", moneda: "CLP", valor: 1_000_000, division: 60, ...d });
const gasto = (d: Partial<Gasto> = {}): Gasto => ({ id: "g", nombre: "Gasto", moneda: "CLP", valor: 200_000, forma: "unico", mes: 1, meses: null, antesDeRepartir: false, ...d });
const datos = (d: Partial<DatosSupuesto> = {}): DatosSupuesto => ({
  inicio: "2026-11", meses: 3, uf: 40_000, equipo: { consultorA: "a", consultorB: "b", referidor: "r" }, ingresos: [ingreso()], gastos: [], ...d,
});
const personas = (d: DatosSupuesto) => Object.fromEntries(calcularSupuesto(d, null).porPersona.map((p) => [p.id, p.monto]));

describe("supuestos", () => {
  it("reparte 70/10/20 y los gastos salen de la parte de la empresa", () => {
    const d = datos({ gastos: [gasto()] });
    expect(personas(d)).toEqual({ a: 420_000, b: 280_000, r: 100_000 });
    expect(calcularSupuesto(d, null)).toMatchObject({ ingresos: 1_000_000, gastos: 200_000, personas: 800_000, empresa: 0 });
  });

  it("un gasto antes de repartir baja la parte de todos", () => {
    const d = datos({ gastos: [gasto({ antesDeRepartir: true })] });
    expect(personas(d)).toEqual({ a: 336_000, b: 224_000, r: 80_000 });
    expect(calcularSupuesto(d, null).empresa).toBe(160_000);
  });

  it("un gasto anterior a los cobros se recupera con los siguientes y muestra cuánto hay que financiar", () => {
    const r = calcularSupuesto(datos({ ingresos: [ingreso({ mes: 2 })], gastos: [gasto({ antesDeRepartir: true })] }), null);
    expect(r.filas.map((f) => f.acumulado)).toEqual([-200_000, 160_000, 160_000]);
    expect(r.minimo).toMatchObject({ mes: "2026-11", acumulado: -200_000 });
  });

  it("si lo cobrado no cubre el gasto, la empresa pone la diferencia y no se reparte", () => {
    const r = calcularSupuesto(datos({ gastos: [gasto({ antesDeRepartir: true, valor: 1_500_000 })] }), null);
    expect(r).toMatchObject({ personas: 0, empresa: -500_000 });
    expect(r.avisos.join()).toMatch(/no alcanza/);
  });

  it("las cuotas suman exactamente el total y lo mensual llega al final del período", () => {
    const r = calcularSupuesto(datos({ ingresos: [ingreso({ forma: "cuotas", cuotas: 3 }), ingreso({ id: "m", forma: "mensual", valor: 10, moneda: "UF", mes: 2 })] }), null);
    expect(r.porIngreso.get("i")).toBe(1_000_000);
    expect(r.porIngreso.get("m")).toBe(800_000);
    expect(r.filas.map((f) => f.mes)).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(r.avisos).toEqual([]);
  });

  it("avisa lo que cae después del último mes", () => {
    const r = calcularSupuesto(datos({ ingresos: [ingreso({ forma: "cuotas", cuotas: 4 })] }), null);
    expect(r.ingresos).toBe(750_000);
    expect(r.avisos.join()).toMatch(/después del último mes/);
  });

  it("el éxito descuenta una sola vez lo ya pagado, sin parte para quien trajo al cliente", () => {
    const exito = ingreso({ id: "x", forma: "exito", moneda: "UF", valor: 100_000_000, feePct: 8, mes: 3 });
    const r = calcularSupuesto(datos({ ingresos: [exito, { ...exito, id: "y" }, ingreso({ descuentaExito: true, mes: 3 })] }), null);
    expect(r.porIngreso.get("x")).toBe(7_000_000);
    expect(r.porIngreso.get("y")).toBe(8_000_000);
    expect(r.descontado).toBe(1_000_000);
    expect(r.porPersona.find((p) => p.id === "r")?.monto).toBe(100_000);
  });

  it("sin equipo ni UF calcula igual y avisa", () => {
    const r = calcularSupuesto(datos({ uf: null, equipo: { consultorA: null, consultorB: null, referidor: null }, ingresos: [ingreso(), ingreso({ id: "u", moneda: "UF" })] }), null);
    expect(r.porPersona).toEqual([{ id: SIN_ASIGNAR, monto: 700_000 }]);
    expect(r.empresa).toBe(300_000);
    expect(r.avisos).toHaveLength(2);
  });

  it("sin UF fijada usa la del día; si está fijada, esa", () => {
    const d = (uf: number | null) => datos({ uf, ingresos: [ingreso({ moneda: "UF", valor: 10 })] });
    expect(calcularSupuesto(d(null), 41_654.38)).toMatchObject({ ingresos: 416_544, avisos: [] });
    expect(calcularSupuesto(d(40_000), 41_654.38).ingresos).toBe(400_000);
  });

  it("parte de los ítems abiertos del encargo, desde el mes en que empieza", () => {
    const base: Item = {
      id: "1", encargoId: "e", nombre: "Fee", forma: "mensual", moneda: "UF", valor: 60, cuotas: null, inicio: "2027-01-15", meses: 18, feePct: null, descuentaExito: true,
      pctConsultores: 70, pctReferidor: 10, consultorA: null, consultorB: null, pctConsultorA: 70, activo: true,
    };
    const d = supuestoDeEncargo("2026-12-22", { consultorA: "a", consultorB: "b", referidor: null }, [base, { ...base, id: "2", activo: false }]);
    expect(d).toMatchObject({ inicio: "2026-12", meses: 19, ingresos: [{ mes: 2, meses: 18, division: 70, descuentaExito: true }] });
    expect(datosSupuestoSchema.safeParse(d).success).toBe(true);
    expect(calcularSupuesto(d, 40_000).avisos).toEqual([]);
  });

  it("rechaza repartos sobre 100% y consultores repetidos", () => {
    const valido = (d: DatosSupuesto) => datosSupuestoSchema.safeParse(d).success;
    expect(valido(datos())).toBe(true);
    expect(valido(datos({ ingresos: [ingreso({ pctConsultores: 95 })] }))).toBe(false);
    expect(valido(datos({ equipo: { consultorA: "a", consultorB: "a", referidor: null } }))).toBe(false);
  });
});

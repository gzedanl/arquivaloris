import { describe, expect, it } from "vitest";
import {
  calcularExito,
  cuentaPago,
  datosReparto,
  errorItem,
  exitoPorAgendar,
  itemDePropuesta,
  limpiarItem,
  pendienteItem,
  repartirPago,
  resumenLiquidaciones,
  saldoPorDescontar,
  type Item,
  type Pago,
} from "@/lib/erp/liquidaciones";
import { normalizarConfigReparto } from "@/lib/erp/reparto";

const base = { pctConsultores: 70, pctReferidor: 10, consultorA: "a", consultorB: "b", pctConsultorA: 60, referidor: "r" };
const montos = (l: { monto: number }[]) => l.map((x) => x.monto);
const item = (d: Partial<Item> = {}): Item => ({
  id: "i", encargoId: "e", nombre: "Ítem", forma: "cuotas", moneda: "UF", valor: 100, cuotas: 2, inicio: null, meses: null, feePct: null, descuentaExito: true,
  pctConsultores: 70, pctReferidor: 10, consultorA: null, consultorB: null, pctConsultorA: null, activo: true, ...d,
});
const pago = (d: Partial<Pago> = {}): Pago => ({
  id: "p", encargoId: "e", itemId: "i", cobroId: null, fecha: "2026-12-01", montoBase: null, montoOrigen: 50, ufValor: 40000, montoNeto: 2_600_000, descuento: 0, nota: null, liquidaciones: [], ...d,
});

describe("reparto de un pago", () => {
  it("70/10/20 con consultores 60/40", () => {
    expect(montos(repartirPago(10_000_000, base))).toEqual([4_200_000, 2_800_000, 1_000_000, 2_000_000]);
  });
  it("éxito: 8% y 70/30, con consultores 70/30", () => {
    const { neto } = calcularExito(100_000_000, 8, 0);
    expect(montos(repartirPago(neto, { ...base, pctReferidor: 0, pctConsultorA: 70 }))).toEqual([3_920_000, 1_680_000, 2_400_000]);
  });
  it("sin nadie que traiga al cliente, su parte queda en la empresa", () => {
    expect(repartirPago(1_000_000, { ...base, referidor: null }).at(-1)).toMatchObject({ rol: "empresa", monto: 300_000, pct: 30 });
  });
  it("quien trae al cliente y además trabaja recibe ambas partes", () => {
    const l = repartirPago(1_000_000, { ...base, referidor: "a" }).filter((x) => x.participanteId === "a");
    expect(montos(l)).toEqual([420_000, 100_000]);
  });
  it("siempre suma lo cobrado", () => {
    for (const n of [0, 1, 3, 999_999, 1_234_567]) {
      const m = montos(repartirPago(n, base));
      expect(m.reduce((s, x) => s + x, 0)).toBe(n);
      expect(m.every((x) => x >= 0)).toBe(true);
    }
  });
});

describe("ítems", () => {
  const equipo = { consultorA: "a", consultorB: "b", referidor: null };
  it("la división se define en cada ítem", () => {
    expect(datosReparto(equipo, item())).toBeNull();
    expect(errorItem(item(), equipo)).toMatch(/divide/);
    expect(datosReparto(equipo, item({ pctConsultorA: 90 }))).toMatchObject({ consultorA: "a", consultorB: "b", pctConsultorA: 90 });
    expect(datosReparto({ ...equipo, consultorB: null }, item({ pctConsultorA: 60 }))?.pctConsultorA).toBe(100);
  });
  it("un ítem puede tener otros consultores", () => {
    expect(datosReparto(equipo, item({ consultorA: "c" }))).toMatchObject({ consultorA: "c", consultorB: null, pctConsultorA: 100 });
  });
  it("cuotas: falta el resto del total", () => {
    expect(pendienteItem(item(), [pago()], "2026-12-22")).toBe(50);
  });
  it("mensual: acumula desde el inicio, hasta los meses pactados o el cierre", () => {
    const m = item({ forma: "mensual", valor: 60, cuotas: null, inicio: "2026-11-01" });
    expect(pendienteItem(m, [pago({ montoOrigen: 60 })], "2027-01-15")).toBe(120);
    expect(pendienteItem({ ...m, meses: 2 }, [], "2027-06-15")).toBe(120);
    expect(pendienteItem({ ...m, activo: false }, [], "2027-01-15")).toBe(0);
  });
  it("el éxito va en pesos, sin parte para quien trajo al cliente", () => {
    expect(limpiarItem(item({ forma: "exito", feePct: 8 }))).toMatchObject({ moneda: "CLP", valor: null, cuotas: null, pctReferidor: 0, descuentaExito: false });
  });
  it("cada línea de la propuesta es un ítem; sin monto no crea ninguno", () => {
    const l = { descripcion: "Fee", modalidad: "mensual" as const, montoUf: 10, meses: 6, pctExito: null };
    expect(itemDePropuesta(l, "2026-12-22")).toMatchObject({ forma: "mensual", valor: 10, meses: 6, inicio: "2026-12-22", feePct: null });
    expect(itemDePropuesta({ ...l, montoUf: null }, "2026-12-22")).toBeNull();
    expect(itemDePropuesta({ ...l, modalidad: "exito", pctExito: 8 }, "2026-12-22")).toMatchObject({ forma: "exito", feePct: 8, inicio: null, meses: null });
  });
});

describe("descuento del éxito", () => {
  const items = [item(), item({ id: "t", descuentaExito: false }), item({ id: "x", forma: "exito", feePct: 8, valor: null, descuentaExito: false })];
  const pagos = [pago(), pago({ id: "p2" }), pago({ id: "p3", itemId: "t", montoNeto: 999 })];
  it("rebaja lo pagado una sola vez", () => {
    expect(saldoPorDescontar(items, pagos)).toBe(5_200_000);
    expect(cuentaPago(items[2], 100_000_000, null, 5_200_000)).toEqual({ fee: 8_000_000, descuento: 5_200_000, neto: 2_800_000 });
    const exito = pago({ id: "p4", itemId: "x", montoBase: 100_000_000, montoOrigen: null, montoNeto: 2_800_000, descuento: 5_200_000 });
    expect(saldoPorDescontar(items, [...pagos, exito])).toBe(0);
    expect(exitoPorAgendar(150_000_000, items[2], items, [...pagos, exito], [])).toMatchObject({ base: 50_000_000, neto: 4_000_000, agendado: false });
  });
  it("si lo pagado supera la comisión, queda en cero y el saldo pasa al siguiente", () => {
    expect(calcularExito(10_000_000, 8, 5_200_000)).toEqual({ fee: 800_000, descuento: 800_000, neto: 0 });
  });
});

describe("resumen y configuración", () => {
  it("suma por persona aunque haya cambiado de nombre", () => {
    const l = { rol: "consultor" as const, participanteId: "a", pct: 70, fechaPago: null };
    const pagos = [
      pago({ montoNeto: 100, liquidaciones: [{ ...l, id: "1", beneficiario: "Ana", monto: 70, estado: "pendiente" }, { id: "2", rol: "empresa", participanteId: null, beneficiario: null, pct: 30, monto: 30, estado: "pendiente", fechaPago: null }] }),
      pago({ montoNeto: 70, liquidaciones: [{ ...l, id: "3", beneficiario: "Ana P.", monto: 70, estado: "pagado", fechaPago: "2026-12-02" }] }),
    ];
    expect(resumenLiquidaciones(pagos, new Map([["a", "Ana Pérez"]]))).toEqual({ cobrado: 170, empresa: 30, porPagar: 70, pagado: 70, personas: [{ id: "a", nombre: "Ana Pérez", pendiente: 70, pagado: 70 }] });
  });
  it("los valores frecuentes se conservan y una configuración antigua sigue valiendo", () => {
    expect(normalizarConfigReparto({ valoresItem: { evaluacion: 5 } }).valoresItem).toEqual({ evaluacion: 5 });
    expect(normalizarConfigReparto({}).valoresItem).toEqual({});
  });
});

import { describe, expect, it } from "vitest";
import {
  avisosAsignacion,
  CONFIG_REPARTO_DEFECTO,
  modeloLiberado,
  normalizarConfigReparto,
  repartirEncargo,
  retenidoPorPropiedad,
  totalizar,
  type Asignacion,
  type ConfigReparto,
  type CobroReparto,
} from "@/lib/erp/reparto";

// Montos y participantes ficticios.
const cfg: Pick<ConfigReparto, "modelo" | "liberada" | "exitoConVenta"> = { modelo: [10, 15, 5, 70], liberada: "reinversion", exitoConVenta: true };
let n = 0;
const cobro = (p: Partial<CobroReparto>): CobroReparto => ({
  id: `c${++n}`,
  encargoId: "e1",
  concepto: "x",
  origen: "unico",
  moneda: "UF",
  monto: 100,
  vence: "2027-01-01",
  estado: "pagado",
  pagadoEl: "2027-01-01",
  ...p,
});
const asig = (p: Partial<Asignacion> = {}): Asignacion => ({
  venta: [{ participanteId: "a", pct: 100 }],
  ejecucion: [
    { participanteId: "a", pct: 40 },
    { participanteId: "b", pct: 60 },
  ],
  terceros: [],
  costoExterno: 0,
  monedaCosto: "UF",
  todoBasal: false,
  ...p,
});
const cerca = (x: number, y: number) => expect(x).toBeCloseTo(y, 6);

describe("reparto de ingresos", () => {
  it("un pago único reparte con el modelo y divide venta y ejecución entre participantes", () => {
    const { lineas } = repartirEncargo([cobro({ monto: 100 })], asig(), cfg, true);
    const l = lineas[0];
    cerca(l.destinos.venta, 10);
    cerca(l.destinos.basal, 15);
    cerca(l.destinos.reinversion, 5);
    cerca(l.destinos.ejecucion, 70);
    cerca(l.porParticipante.a, 10 + 28);
    cerca(l.porParticipante.b, 42);
    expect(l.sinAsignar).toBe(0);
  });

  it("la comisión de venta va solo en la primera mensualidad; después se libera a reinversión", () => {
    const cobros = [1, 2, 3].map((m) => cobro({ origen: "mensual", monto: 60, vence: `2027-0${m}-01`, pagadoEl: `2027-0${m}-05` }));
    const { lineas } = repartirEncargo(cobros, asig(), cfg, true);
    cerca(lineas[0].destinos.venta, 6);
    cerca(lineas[1].destinos.venta, 0);
    cerca(lineas[1].destinos.reinversion, 9);
    expect(modeloLiberado([10, 15, 5, 70], "mixto")).toEqual([0, 20, 10, 70]);
    expect(modeloLiberado([10, 15, 5, 70], "ejecucion")).toEqual([0, 15, 5, 80]);
  });

  it("la primera mensualidad se define por contrato aunque se pague después", () => {
    const m1 = cobro({ origen: "mensual", monto: 60, vence: "2027-01-01", estado: "pendiente", pagadoEl: null });
    const m2 = cobro({ origen: "mensual", monto: 60, vence: "2027-02-01" });
    const { lineas } = repartirEncargo([m1, m2], asig(), cfg, true);
    expect(lineas).toHaveLength(1);
    cerca(lineas[0].destinos.venta, 0);
  });

  it("el costo externo se descuenta primero y el déficit pasa a los cobros siguientes", () => {
    const setup = cobro({ monto: 50, vence: "2027-01-01" });
    const m1 = cobro({ origen: "mensual", monto: 20, vence: "2027-02-01", pagadoEl: "2027-02-01" });
    const m2 = cobro({ origen: "mensual", monto: 20, vence: "2027-03-01", pagadoEl: "2027-03-01" });
    const r = repartirEncargo([setup, m1, m2], asig({ costoExterno: 65 }), cfg, true);
    cerca(r.lineas[0].base, 0);
    cerca(r.lineas[1].costo, 15);
    cerca(r.lineas[1].base, 5);
    cerca(r.lineas[2].base, 20);
    expect(r.deficit.UF).toBe(0);
    const solo = repartirEncargo([setup], asig({ costoExterno: 65 }), cfg, true);
    const t = totalizar(solo.lineas, [solo.deficit]);
    cerca(t.UF!.deficit, 15);
  });

  it("todo a basal deja lo distribuible en la caja de la empresa", () => {
    const { lineas } = repartirEncargo([cobro({ monto: 100 }), cobro({ origen: "mensual", monto: 20 })], asig({ todoBasal: true }), cfg, true);
    for (const l of lineas) {
      cerca(l.destinos.basal, l.base);
      expect(Object.keys(l.porParticipante)).toHaveLength(0);
    }
  });

  it("los terceros se llevan su porcentaje de la base antes del modelo", () => {
    const { lineas } = repartirEncargo([cobro({ monto: 100 })], asig({ terceros: [{ participanteId: "i", pct: 20 }] }), cfg, true);
    cerca(lineas[0].porParticipante.i, 20);
    cerca(lineas[0].destinos.ejecucion, 56);
  });

  it("el fee de éxito puede ir sin comisión de venta", () => {
    const { lineas } = repartirEncargo([cobro({ origen: "exito", monto: 100 })], asig(), { ...cfg, exitoConVenta: false }, true);
    cerca(lineas[0].destinos.venta, 0);
  });

  it("lo que no suma 100 queda sin asignar y se avisa", () => {
    const a = asig({ ejecucion: [{ participanteId: "b", pct: 50 }] });
    const { lineas } = repartirEncargo([cobro({ monto: 100 })], a, cfg, true);
    cerca(lineas[0].sinAsignar, 35);
    expect(avisosAsignacion(a)).toHaveLength(1);
    expect(avisosAsignacion(undefined)).toHaveLength(1);
  });

  it("proyectado incluye lo agendado; cobrado solo lo pagado; anulados nunca", () => {
    const cobros = [cobro({ monto: 100 }), cobro({ monto: 50, estado: "facturado", pagadoEl: null }), cobro({ monto: 30, estado: "anulado" })];
    expect(totalizar(repartirEncargo(cobros, asig(), cfg, true).lineas).UF!.ingreso).toBe(100);
    expect(totalizar(repartirEncargo(cobros, asig(), cfg, false).lineas).UF!.ingreso).toBe(150);
  });

  it("separa monedas y reparte lo retenido por propiedad solo como referencia", () => {
    const t = totalizar(repartirEncargo([cobro({ monto: 100 }), cobro({ moneda: "CLP", monto: 1000 })], asig(), cfg, true).lineas);
    cerca(t.CLP!.destinos.basal, 150);
    const ref = retenidoPorPropiedad(t.UF!, [{ id: "a", nombre: "A", tipo: "socio", propiedadPct: 50 }]);
    cerca(ref.a, 10);
  });

  it("la configuración guardada inválida vuelve a los valores por defecto", () => {
    const c = normalizarConfigReparto({ modelo: [50, 50, 50, 0], participantes: [{ id: "a", nombre: "", tipo: "socio", propiedadPct: 0 }], encargos: { e1: { venta: "x" } } });
    expect(c.modelo).toEqual(CONFIG_REPARTO_DEFECTO.modelo);
    expect(c.participantes).toHaveLength(0);
    expect(c.encargos).toEqual({});
    const viejo = normalizarConfigReparto({ encargos: { e1: { venta: [], ejecucion: [], terceros: [], costoExterno: 0, monedaCosto: "UF" } } });
    expect(viejo.encargos.e1.todoBasal).toBe(false);
  });
});

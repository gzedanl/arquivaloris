import { describe, expect, it } from "vitest";
import { estadoCobroVisible, feeExito, planDeCobros, resumenCobranza, sumarMeses, type CobroBase } from "@/lib/erp/cobranza";

describe("plan de cobros de una propuesta aceptada", () => {
  it("pagos únicos al inicio, una cuota por mes y el éxito aparte", () => {
    const p = planDeCobros(
      [
        { descripcion: "Puesta en marcha", modalidad: "unico", montoUf: 120, meses: null, pctExito: null },
        { descripcion: "Acompañamiento", modalidad: "mensual", montoUf: 40, meses: 3, pctExito: null },
        { descripcion: "Éxito", modalidad: "exito", montoUf: null, meses: null, pctExito: 7 },
        { descripcion: "Sin monto", modalidad: "unico", montoUf: 0, meses: null, pctExito: null },
      ],
      "2027-01-31",
    );
    expect(p.feeExitoPct).toBe(7);
    expect(p.cobros.map((c) => [c.monto, c.vence])).toEqual([
      [120, "2027-01-31"],
      [40, "2027-01-31"],
      [40, "2027-02-28"],
      [40, "2027-03-31"],
    ]);
    expect(p.cobros[2].concepto).toBe("Acompañamiento (mes 2 de 3)");
  });
  it("suma meses cruzando años", () => {
    expect(sumarMeses("2026-12-15", 1)).toBe("2027-01-15");
    expect(sumarMeses("2028-01-31", 1)).toBe("2028-02-29");
  });
});

describe("estado y resumen de cobranza", () => {
  const hoy = "2026-12-14";
  const c = (p: Partial<CobroBase>): CobroBase => ({ moneda: "UF", monto: 10, vence: hoy, estado: "pendiente", pagadoEl: null, ...p });
  it("vencido solo si sigue abierto y la fecha pasó", () => {
    expect(estadoCobroVisible(c({ vence: "2026-12-13" }), hoy)).toBe("vencido");
    expect(estadoCobroVisible(c({ vence: "2026-12-13", estado: "facturado" }), hoy)).toBe("vencido");
    expect(estadoCobroVisible(c({ vence: "2026-12-13", estado: "pagado" }), hoy)).toBe("pagado");
    expect(estadoCobroVisible(c({}), hoy)).toBe("pendiente");
  });
  it("separa por moneda e ignora los anulados", () => {
    const r = resumenCobranza(
      [
        c({ monto: 100 }),
        c({ monto: 50, estado: "facturado", vence: "2026-12-01" }),
        c({ monto: 30, estado: "pagado", pagadoEl: "2026-12-05" }),
        c({ monto: 999, estado: "anulado" }),
        c({ monto: 5_000_000, moneda: "CLP", vence: "2027-01-10" }),
      ],
      hoy,
    );
    expect(r.UF).toEqual({ porFacturar: 100, porPagar: 50, vencido: 50, cobradoMes: 30, proximos30: 100 });
    expect(r.CLP?.proximos30).toBe(5_000_000);
  });
});

describe("fee de éxito", () => {
  it("es el % de lo cerrado, menos lo ya agendado", () => {
    expect(feeExito(1_000_000_000, 7, 0)).toEqual({ total: 70_000_000, yaCobrado: 0, pendiente: 70_000_000 });
    expect(feeExito(1_500_000_000, 7, 70_000_000).pendiente).toBe(35_000_000);
    expect(feeExito(1_000_000_000, 7, 80_000_000).pendiente).toBe(0);
  });
});

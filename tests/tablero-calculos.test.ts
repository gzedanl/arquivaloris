import { describe, expect, it } from "vitest";
import { aFechaIso, aNumero, leerCsv } from "@/lib/tablero/importar/leer";
import { camposFaltantes, convertir, proponerMapeo } from "@/lib/tablero/importar/mapeo";
import { comportamientoPago, deudores, fotoCartera, montoRecuperado } from "@/lib/tablero/calculos/cartera";
import { costearLineas, margenPor, margenTotal } from "@/lib/tablero/calculos/margen";
import { proyectarCaja, SEMANAS } from "@/lib/tablero/calculos/caja";
import { conciliar } from "@/lib/tablero/calculos/conciliacion";
import { analizar } from "@/lib/tablero/calculos/analisis";
import { calcularAlertas } from "@/lib/tablero/calculos/alertas";
import { generarEjemplo } from "@/lib/tablero/ejemplo";
import { SUPUESTOS_POR_DEFECTO, normalizarSupuestos } from "@/lib/tablero/supuestos";
import type { DatosTablero, DocumentoCobro, LineaVenta } from "@/lib/tablero/tipos";

const vacio = (): DatosTablero => ({ ventas: [], cobros: [], pagos: [], banco: [], sii: [], compromisos: [], costos: [], audiencia: [] });
const linea = (p: Partial<LineaVenta>): LineaVenta => ({
  fecha: "2026-11-10", documento: "1", clienteCodigo: "C1", clienteNombre: "Uno", producto: "P", ruta: "R1",
  vendedor: "V", cantidad: 1, ventaNeta: 100_000, costo: 70_000, descuento: 0, ...p,
});
const doc = (p: Partial<DocumentoCobro>): DocumentoCobro => ({
  documento: "1", clienteCodigo: "C1", clienteNombre: "Uno", emision: "2026-10-01", vencimiento: "2026-10-31",
  monto: 119_000, saldo: 0, fechaPago: null, ...p,
});

describe("lectura de planillas", () => {
  it("lee números con formato chileno e internacional", () => {
    expect(aNumero("1.234.567")).toBe(1234567);
    expect(aNumero("1.234")).toBe(1234);
    expect(aNumero("1.234,50")).toBe(1234.5);
    expect(aNumero("1,234,567.25")).toBe(1234567.25);
    expect(aNumero("$ -12.300")).toBe(-12300);
    expect(aNumero("(500)")).toBe(-500);
    expect(aNumero("12,5")).toBe(12.5);
    expect(aNumero("abc")).toBeNull();
    expect(aNumero(42)).toBe(42);
  });

  it("lee fechas dd-mm-aaaa, ISO, serie de Excel y Date", () => {
    expect(aFechaIso("05-11-2026")).toBe("2026-11-05");
    expect(aFechaIso("5/11/26")).toBe("2026-11-05");
    expect(aFechaIso("2026-11-05")).toBe("2026-11-05");
    expect(aFechaIso(46331)).toBe("2026-11-05");
    expect(aFechaIso(new Date(Date.UTC(2026, 10, 5)))).toBe("2026-11-05");
    expect(aFechaIso("31-02-2026")).toBeNull();
  });

  it("lee CSV con punto y coma y comillas", () => {
    const t = leerCsv('﻿Fecha;Cliente;Monto\r\n01-11-2026;"Almacén ""El Sol""; Ltda";1.000\r\n');
    expect(t).toEqual([["Fecha", "Cliente", "Monto"], ["01-11-2026", 'Almacén "El Sol"; Ltda', "1.000"]]);
  });

  it("reconoce las columnas del Registro de Ventas del SII y convierte notas de crédito", () => {
    const enc = ["Nro", "Tipo Doc", "Tipo Venta", "Rut cliente", "Razon Social", "Folio", "Fecha Docto", "Fecha Recepcion", "Monto Exento", "Monto Neto", "Monto IVA", "Monto total"];
    const m = proponerMapeo("sii_ventas", enc);
    expect(m.folio).toBe(5);
    expect(m.fecha).toBe(6);
    expect(m.neto).toBe(9);
    expect(m.total).toBe(11);
    expect(m.rut).toBe(3);
    expect(camposFaltantes("sii_ventas", m)).toEqual([]);
    const { filas } = convertir("sii_ventas", [["1", "61", "Del Giro", "1-9", "X", "77", "03/11/2026", "", "0", "-10000", "-1900", "-11900"]], m);
    expect(filas[0]).toMatchObject({ tipoDoc: 61, neto: 10000, total: 11900, fecha: "2026-11-03" });
  });

  it("informa filas con errores y recuerda el mapeo anterior", () => {
    const m = proponerMapeo("banco", ["Fec.", "Glosa", "Cargos", "Abonos", "Saldo"], { fecha: "Fec." });
    expect(m).toMatchObject({ fecha: 0, descripcion: 1, cargo: 2, abono: 3, saldo: 4 });
    const r = convertir("banco", [["01-11-2026", "Pago", "1.000", "", "5.000"], ["xx", "Mal", "", "", ""]], m);
    expect(r.filas).toEqual([{ fecha: "2026-11-01", descripcion: "Pago", monto: -1000, saldo: 5000, cuenta: null }]);
    expect(r.errores).toEqual([{ fila: 3, mensaje: "fecha no válida" }]);
  });
});

describe("cartera", () => {
  it("calcula el comportamiento de pago ponderado por monto", () => {
    const c = comportamientoPago([
      doc({ documento: "1", monto: 100, fechaPago: "2026-11-10" }), // 40 días desde emisión, 10 de atraso
      doc({ documento: "2", monto: 300, fechaPago: "2026-10-31" }), // 30 días, 0 de atraso
    ]);
    expect(c.get("C1")!.diasPago).toBeCloseTo(32.5);
    expect(c.get("C1")!.atraso).toBeCloseTo(2.5);
  });

  it("arma la foto de antigüedad, días de calle y monto recuperado", () => {
    const cobros = [
      doc({ documento: "a", emision: "2026-12-01", vencimiento: "2026-12-31", saldo: 119_000 }), // por vencer
      doc({ documento: "b", emision: "2026-09-01", vencimiento: "2026-10-01", saldo: 119_000 }), // 75 días
      doc({ documento: "c", emision: "2026-09-01", vencimiento: "2026-09-15", fechaPago: "2026-12-05", saldo: 0 }), // recuperado
    ];
    const f = fotoCartera(cobros, "2026-12-15", "2026-12-15");
    expect(f.saldo).toBe(238_000);
    expect(f.tramos.por_vencer).toBe(119_000);
    expect(f.tramos["61_90"]).toBe(119_000);
    expect(f.vencida30).toBe(119_000);
    expect(f.diasCalle).toBeCloseTo((238_000 / 119_000) * 90);
    expect(montoRecuperado(cobros, "2026-12")).toBe(119_000);
    const d = deudores(cobros, "2026-12-15");
    expect(d[0]).toMatchObject({ clienteCodigo: "C1", saldo: 238_000, vencido: 119_000, atrasoMaximo: 75 });
  });
});

describe("margen y costo de servir", () => {
  it("reparte el flete de la ruta entre sus entregas y suma el costo financiero del plazo", () => {
    const lineas = [
      linea({ documento: "1", clienteCodigo: "C1", ventaNeta: 300_000, costo: 200_000, descuento: 30_000, fecha: "2026-11-02" }),
      linea({ documento: "2", clienteCodigo: "C2", clienteNombre: "Dos", ventaNeta: 100_000, costo: 70_000, fecha: "2026-11-30" }),
    ];
    const comp = comportamientoPago([doc({ clienteCodigo: "C1", fechaPago: "2026-10-31" })]); // C1 paga a 30 días
    const s = { ...SUPUESTOS_POR_DEFECTO.margen, tasaFinancieraMensual: 0.01, fletes: [{ ruta: "R1", costoMensual: 40_000 }] };
    const c = costearLineas(lineas, s, comp);
    expect(c[0].flete).toBe(20_000);
    expect(c[0].costoFinanciero).toBeCloseTo(300_000 * 1.19 * 0.01);
    const porCliente = margenPor(c, "cliente");
    const uno = porCliente.find((f) => f.clave === "C1")!;
    expect(uno.ventaLista).toBe(330_000);
    expect(uno.margenBruto).toBe(100_000);
    expect(uno.margenContribucion).toBeCloseTo(100_000 - 20_000 - 3570);
    expect(uno.costoServir).toBeCloseTo(30_000 + 20_000 + 3570);
    expect(margenTotal(c).ventaNeta).toBe(400_000);
  });
});

describe("caja a 13 semanas", () => {
  it("cobra según el atraso histórico del cliente y resta egresos", () => {
    const d = vacio();
    d.banco = [{ fecha: "2026-12-01", descripcion: "", monto: 0, saldo: 1_000_000, cuenta: null }];
    d.cobros = [
      // Historial: el cliente paga 10 días tarde.
      doc({ documento: "h", emision: "2026-09-01", vencimiento: "2026-10-01", fechaPago: "2026-10-11" }),
      // Abierto, vence el 2026-12-10: se espera el 2026-12-20 (semana 3).
      doc({ documento: "x", emision: "2026-11-10", vencimiento: "2026-12-10", saldo: 500_000 }),
    ];
    d.pagos = [{ documento: "p", proveedor: "P", emision: null, vencimiento: "2026-12-05", saldo: 300_000 }];
    const s = normalizarSupuestos({ caja: { remuneracionesMensuales: 200_000, diaRemuneraciones: 30, tasaPpm: 0 } });
    const base = proyectarCaja(d, s, "2026-12-01", "base");
    expect(base.semanas).toHaveLength(SEMANAS);
    expect(base.semanas[2].cobrosCartera).toBe(500_000);
    expect(base.semanas[0].proveedores).toBe(300_000);
    expect(base.semanas[4].remuneraciones).toBe(200_000); // 30 de diciembre
    expect(base.semanas[0].saldoFinal).toBe(700_000);
    const est = proyectarCaja(d, s, "2026-12-01", "estresado");
    expect(est.semanas[3].cobrosCartera).toBe(500_000); // 7 días más tarde
  });

  it("marca la primera semana negativa", () => {
    const d = vacio();
    d.banco = [{ fecha: "2026-12-01", descripcion: "", monto: 0, saldo: 100, cuenta: null }];
    d.pagos = [{ documento: "p", proveedor: "P", emision: null, vencimiento: "2026-12-12", saldo: 1000 }];
    const r = proyectarCaja(d, SUPUESTOS_POR_DEFECTO, "2026-12-01", "base");
    expect(r.primeraNegativa).toBe(2);
  });
});

describe("conciliación con el SII", () => {
  it("compara ventas netas por mes y descuenta notas de crédito", () => {
    const ventas = [linea({ documento: "10", ventaNeta: 100_000 }), linea({ documento: "11", ventaNeta: 50_000 })];
    const sii = [
      { libro: "ventas" as const, tipoDoc: 33, folio: "10", rut: "", razonSocial: "", fecha: "2026-11-10", exento: 0, neto: 100_000, iva: 0, total: 0 },
      { libro: "ventas" as const, tipoDoc: 33, folio: "12", rut: "", razonSocial: "", fecha: "2026-11-11", exento: 0, neto: 60_000, iva: 0, total: 0 },
      { libro: "ventas" as const, tipoDoc: 61, folio: "1", rut: "", razonSocial: "", fecha: "2026-11-12", exento: 0, neto: 10_000, iva: 0, total: 0 },
    ];
    const [m] = conciliar(ventas, sii);
    expect(m).toMatchObject({ mes: "2026-11", ventasErp: 150_000, ventasSii: 150_000, cuadra: true, soloSii: ["12"], soloErp: ["11"] });
  });
});

describe("datos de ejemplo", () => {
  it("generan un tablero completo y coherente", () => {
    const { datos, supuestos } = generarEjemplo("2026-12-13");
    const a = analizar(datos, supuestos)!;
    expect(a.corte).toBe("2026-12-13");
    expect(a.meses).toHaveLength(7);
    expect(a.actual.diasCalle).toBeGreaterThan(30);
    expect(a.actual.margenContribucion).toBeGreaterThan(0);
    // La ruta Costa (clientes chicos y lejanos) deja menos margen que el promedio.
    const rutas = margenPor(a.lineas, "ruta");
    const costa = rutas.find((r) => r.clave === "Costa")!;
    expect(costa.pctContribucion!).toBeLessThan(margenTotal(a.lineas).pctContribucion!);
    // Un mes con diferencias contra el SII.
    expect(a.conciliacion.filter((m) => !m.cuadra)).toHaveLength(1);
    // El escenario estresado queda bajo el base.
    expect(a.caja.estresado.saldoMinimo.saldo).toBeLessThan(a.caja.base.saldoMinimo.saldo);
    expect(calcularAlertas(datos, supuestos, a.corte, a.caja).some((x) => x.tipo === "cliente_atraso")).toBe(true);
    // Determinista.
    expect(generarEjemplo("2026-12-13").datos.ventas.length).toBe(datos.ventas.length);
  });
});

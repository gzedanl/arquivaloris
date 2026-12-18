/**
 * Regresión de la distribuidora: los números de la distribuidora de ejemplo, a una fecha de corte fija,
 * quedaron congelados en tests/fixtures/tablero-distribuidora.json antes de agregar el perfil medio.
 * Si esta prueba falla, algún cambio movió un número de los clientes actuales.
 *
 * El archivo NO se regenera durante un cambio. Solo si un cambio de la distribuidora es intencional:
 *   REGENERAR_REGRESION=1 npx vitest run tests/tablero-regresion.test.ts
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analizar } from "@/lib/tablero/calculos/analisis";
import { calcularAlertas } from "@/lib/tablero/calculos/alertas";
import { margenPor, margenTotal } from "@/lib/tablero/calculos/margen";
import { generarEjemplo } from "@/lib/tablero/ejemplo";
import { normalizarSupuestos } from "@/lib/tablero/supuestos";

const ARCHIVO = path.resolve(import.meta.dirname, "fixtures/tablero-distribuidora.json");
const CORTES = ["2026-11-30", "2026-12-13"];
const DIMS = ["cliente", "producto", "ruta", "vendedor"] as const;

function numeros(corte: string) {
  const { datos, supuestos } = generarEjemplo(corte);
  const a = analizar(datos, supuestos)!;
  const ultimoMes = a.meses[a.meses.length - 1];
  const delMes = a.lineas.filter((l) => l.fecha.startsWith(ultimoMes));
  return {
    corte: a.corte,
    filas: { ventas: datos.ventas.length, cobros: datos.cobros.length, pagos: datos.pagos.length, banco: datos.banco.length, sii: datos.sii.length },
    meses: a.meses,
    indicadores: a.indicadores,
    margenTotal: margenTotal(a.lineas),
    margenPor: Object.fromEntries(DIMS.map((d) => [d, margenPor(a.lineas, d)])),
    margenUltimoMes: Object.fromEntries(DIMS.map((d) => [d, margenPor(delMes, d)])),
    cartera: a.cartera,
    historiaCartera: a.historiaCartera,
    deudores: a.deudores,
    caja: a.caja,
    conciliacion: a.conciliacion,
    alertas: calcularAlertas(datos, supuestos, a.corte, a.caja),
  };
}

describe("regresión de la distribuidora de ejemplo", () => {
  const actual = Object.fromEntries(CORTES.map((c) => [c, numeros(c)]));
  const json = JSON.parse(JSON.stringify(actual));

  if (process.env.REGENERAR_REGRESION === "1" || !existsSync(ARCHIVO)) {
    writeFileSync(ARCHIVO, JSON.stringify(json, null, 1) + "\n");
  }

  for (const corte of CORTES) {
    it(`da los mismos números que antes del perfil medio (corte ${corte})`, () => {
      const congelado = JSON.parse(readFileSync(ARCHIVO, "utf8"));
      expect(json[corte]).toEqual(congelado[corte]);
    });
  }

  it("los supuestos guardados sin bloque del medio se leen igual que antes", () => {
    const { supuestos } = generarEjemplo("2026-11-30");
    expect(normalizarSupuestos(JSON.parse(JSON.stringify(supuestos)))).toEqual(supuestos);
  });
});

/**
 * Alertas semanales: clientes que pasaron a 60 días de atraso y semanas con caja negativa.
 * Cada alerta tiene una clave para no repetirla en el correo de la semana siguiente.
 */
import { diasEntre, fechaCorta } from "../fechas";
import type { Supuestos } from "../supuestos";
import type { DatosTablero } from "../tipos";
import type { ProyeccionCaja } from "./caja";

export interface Alerta {
  clave: string;
  tipo: "cliente_atraso" | "caja_negativa" | "caja_bajo_minimo";
  titulo: string;
  detalle: string;
  monto: number;
}

export function calcularAlertas(
  datos: DatosTablero,
  s: Supuestos,
  corte: string,
  caja: { base: ProyeccionCaja; estresado: ProyeccionCaja },
): Alerta[] {
  const umbral = s.alertas.diasAtraso;
  const alertas: Alerta[] = [];

  // Clientes con documentos que pasaron el umbral de atraso (una alerta por cliente y documento más antiguo).
  const porCliente = new Map<string, { nombre: string; monto: number; docs: string[]; max: number }>();
  for (const c of datos.cobros) {
    if (c.saldo <= 0 || c.fechaPago) continue;
    const atraso = diasEntre(c.vencimiento, corte);
    if (atraso < umbral) continue;
    const x = porCliente.get(c.clienteCodigo) ?? { nombre: c.clienteNombre, monto: 0, docs: [], max: 0 };
    x.monto += c.saldo;
    x.docs.push(c.documento);
    x.max = Math.max(x.max, atraso);
    porCliente.set(c.clienteCodigo, x);
  }
  for (const [codigo, x] of porCliente) {
    alertas.push({
      // La clave cambia si entra un documento nuevo al tramo: se vuelve a avisar.
      clave: `atraso:${umbral}:${codigo}:${x.docs.sort().join(",")}`,
      tipo: "cliente_atraso",
      titulo: `${x.nombre} pasó a ${umbral} días`,
      detalle: `${x.docs.length} documento(s) con más de ${umbral} días de atraso; el más antiguo, ${x.max} días.`,
      monto: x.monto,
    });
  }

  const b = caja.base;
  if (b.primeraNegativa !== null) {
    const w = b.semanas[b.primeraNegativa - 1];
    alertas.push({
      clave: `caja:${corte}`,
      tipo: "caja_negativa",
      titulo: `Caja negativa en la semana ${w.n}`,
      detalle: `En el escenario base el saldo queda bajo cero la semana del ${fechaCorta(w.desde)} al ${fechaCorta(w.hasta)}.`,
      monto: w.saldoFinal,
    });
  } else if (b.primeraBajoMinimo !== null && s.caja.saldoMinimo > 0) {
    const w = b.semanas[b.primeraBajoMinimo - 1];
    alertas.push({
      clave: `minimo:${corte}`,
      tipo: "caja_bajo_minimo",
      titulo: `Caja bajo el mínimo en la semana ${w.n}`,
      detalle: `En el escenario base el saldo baja del mínimo definido la semana del ${fechaCorta(w.desde)} al ${fechaCorta(w.hasta)}.`,
      monto: w.saldoFinal,
    });
  }
  return alertas.sort((a, b) => (a.tipo === "cliente_atraso" ? 1 : 0) - (b.tipo === "cliente_atraso" ? 1 : 0) || b.monto - a.monto);
}

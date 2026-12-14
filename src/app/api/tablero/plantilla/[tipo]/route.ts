import { NextResponse, type NextRequest } from "next/server";
import { generarEjemplo } from "@/lib/tablero/ejemplo";
import { fechaCorta } from "@/lib/tablero/fechas";
import { TIPOS_CARGA, type TipoCarga } from "@/lib/tablero/tipos";

/** Planilla CSV de ejemplo para cada tipo de carga, con datos ficticios. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/tablero/plantilla/[tipo]">) {
  const { tipo } = await ctx.params;
  if (!(TIPOS_CARGA as readonly string[]).includes(tipo)) return new NextResponse(null, { status: 404 });
  const { datos } = generarEjemplo("2026-11-30");
  const f = fechaCorta;
  const n = (x: number) => String(Math.round(x));
  const filas: Record<TipoCarga, () => string[][]> = {
    ventas: () => [
      ["Fecha", "Folio", "Rut Cliente", "Cliente", "Producto", "Ruta", "Vendedor", "Cantidad", "Descuento", "Venta Neta", "Costo"],
      ...datos.ventas.slice(-200).map((l) => [f(l.fecha), l.documento, l.clienteCodigo, l.clienteNombre, l.producto, l.ruta ?? "", l.vendedor ?? "", n(l.cantidad), n(l.descuento), n(l.ventaNeta), n(l.costo)]),
    ],
    cobros: () => [
      ["Documento", "Codigo Cliente", "Cliente", "Fecha Emision", "Fecha Vencimiento", "Monto", "Saldo", "Fecha Pago"],
      ...datos.cobros.slice(-200).map((c) => [c.documento, c.clienteCodigo, c.clienteNombre, f(c.emision), f(c.vencimiento), n(c.monto), n(c.saldo), c.fechaPago ? f(c.fechaPago) : ""]),
    ],
    pagos: () => [["Documento", "Proveedor", "Fecha Emision", "Fecha Vencimiento", "Saldo"], ...datos.pagos.map((p) => [p.documento, p.proveedor, p.emision ? f(p.emision) : "", f(p.vencimiento), n(p.saldo)])],
    banco: () => [
      ["Fecha", "Descripción", "Cargos", "Abonos", "Saldo"],
      ...datos.banco.slice(-200).map((m) => [f(m.fecha), m.descripcion, m.monto < 0 ? n(-m.monto) : "", m.monto > 0 ? n(m.monto) : "", n(m.saldo ?? 0)]),
    ],
    sii_ventas: () => sii("ventas"),
    sii_compras: () => sii("compras"),
  };
  // Mismas columnas que la descarga de detalles del Registro de Compras y Ventas del SII.
  function sii(libro: "ventas" | "compras") {
    const cab =
      libro === "ventas"
        ? ["Nro", "Tipo Doc", "Tipo Venta", "Rut cliente", "Razon Social", "Folio", "Fecha Docto", "Fecha Recepcion", "Monto Exento", "Monto Neto", "Monto IVA", "Monto total"]
        : ["Nro", "Tipo Doc", "Tipo Compra", "RUT Proveedor", "Razon Social", "Folio", "Fecha Docto", "Fecha Recepcion", "Monto Exento", "Monto Neto", "Monto IVA Recuperable", "Monto Total"];
    const docs = datos.sii.filter((d) => d.libro === libro).slice(-200);
    return [cab, ...docs.map((d, i) => [String(i + 1), String(d.tipoDoc), "Del Giro", d.rut, d.razonSocial, d.folio, f(d.fecha), f(d.fecha), n(d.exento), n(d.neto), n(d.iva), n(d.total)])];
  }
  const csv = filas[tipo as TipoCarga]()
    .map((r) => r.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(";"))
    .join("\r\n");
  return new NextResponse("﻿" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="ejemplo-${tipo}.csv"` },
  });
}

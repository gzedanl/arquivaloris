import { NextResponse, type NextRequest } from "next/server";
import { generarEjemplo } from "@/lib/tablero/ejemplo";
import { generarEjemploMedio } from "@/lib/tablero/ejemplo-medio";
import { fechaCorta } from "@/lib/tablero/fechas";
import { TIPOS_CARGA, type TipoCarga } from "@/lib/tablero/tipos";

/** Planilla CSV de ejemplo para cada tipo de carga, con datos ficticios. ?perfil=medio usa el medio de ejemplo. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/tablero/plantilla/[tipo]">) {
  const { tipo } = await ctx.params;
  if (!(TIPOS_CARGA as readonly string[]).includes(tipo)) return new NextResponse(null, { status: 404 });
  const medio = req.nextUrl.searchParams.get("perfil") === "medio" || tipo === "costos" || tipo === "audiencia";
  const { datos } = medio ? generarEjemploMedio("2026-11-30") : generarEjemplo("2026-11-30");
  const f = fechaCorta;
  const n = (x: number) => String(Math.round(x));
  const filas: Record<TipoCarga, () => string[][]> = {
    ventas: () =>
      medio
        ? [
            ["Fecha", "Folio", "Rut Cliente", "Cliente", "Producto", "Soporte", "Tipo de cliente", "Ejecutivo", "Descuento", "Venta Neta"],
            ...datos.ventas.slice(-200).map((l) => [f(l.fecha), l.documento, l.clienteCodigo, l.clienteNombre, l.producto, "", "", l.vendedor ?? "", n(l.descuento), n(l.ventaNeta)]),
          ]
        : [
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
    costos: () => [["Mes", "Soporte", "Centro de costo", "Concepto", "Monto"], ...datos.costos.map((c) => [c.fecha.slice(0, 7), c.soporte ?? "Compartido", c.centro ?? "", c.concepto, n(c.monto)])],
    // Como una exportación mensual de Google Analytics: una columna por métrica.
    audiencia: () => {
      const meses = [...new Set(datos.audiencia.map((a) => a.fecha))].sort();
      const valor = (fecha: string, soporte: string, metrica: string) => {
        const x = datos.audiencia.find((a) => a.fecha === fecha && a.soporte === soporte && a.metrica === metrica);
        return x ? String(x.valor).replace(".", ",") : "";
      };
      return [
        ["Mes", "Soporte", "Sesiones", "Usuarios totales", "Vistas", "Oyentes", "Rating", "Fuente"],
        ...meses.flatMap((m) => [
          [m.slice(0, 7), "Portal web", valor(m, "portal", "visitas"), valor(m, "portal", "usuarios"), valor(m, "portal", "paginas_vistas"), "", "", "Google Analytics"],
          [m.slice(0, 7), "Radio", "", "", "", valor(m, "radio", "oyentes"), "", "Estudio de audiencia radial"],
          [m.slice(0, 7), "TV cable", "", "", "", "", valor(m, "tv_cable", "rating"), "Medición del operador de cable"],
        ]),
      ];
    },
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

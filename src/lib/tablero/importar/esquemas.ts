/** Validación en el servidor de las filas que llegan del navegador. */
import { z } from "zod";
import { METRICAS, SOPORTES, type TipoCarga } from "../tipos";

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const texto = (max = 200) => z.string().max(max);
const entero = z.number().int().min(-1e13).max(1e13);

export const ESQUEMAS = {
  ventas: z.object({
    fecha, documento: texto(60).min(1), clienteCodigo: texto(80).min(1), clienteNombre: texto(200).min(1),
    producto: texto(200).min(1), ruta: texto(80).nullable(), vendedor: texto(120).nullable(),
    cantidad: z.number().min(-1e9).max(1e9), ventaNeta: entero, costo: entero, descuento: entero,
    soporte: texto(80).nullable().optional(), tipoCliente: texto(80).nullable().optional(),
  }),
  cobros: z.object({
    documento: texto(60).min(1), clienteCodigo: texto(80).min(1), clienteNombre: texto(200).min(1),
    emision: fecha, vencimiento: fecha, monto: entero, saldo: entero, fechaPago: fecha.nullable(),
  }),
  pagos: z.object({ documento: texto(60).min(1), proveedor: texto(200).min(1), emision: fecha.nullable(), vencimiento: fecha, saldo: entero }),
  banco: z.object({ fecha, descripcion: texto(300), monto: entero, saldo: z.number().min(-1e13).max(1e13).nullable(), cuenta: texto(80).nullable() }),
  sii: z.object({
    libro: z.enum(["ventas", "compras"]), tipoDoc: z.number().int().min(0).max(999), folio: texto(40).min(1), rut: texto(20),
    razonSocial: texto(200), fecha, exento: entero, neto: entero, iva: entero, total: entero,
  }),
  costos: z.object({ fecha: z.string().regex(/^\d{4}-\d{2}-01$/), soporte: texto(80).nullable(), concepto: texto(200), monto: entero, centro: texto(80).nullable() }),
  audiencia: z.object({ fecha, soporte: z.enum(SOPORTES), metrica: z.enum(METRICAS), valor: z.number().min(0).max(1e13), fuente: texto(120).nullable() }),
} as const;

export const esquemaDe = (tipo: TipoCarga) => (tipo === "sii_ventas" || tipo === "sii_compras" ? ESQUEMAS.sii : ESQUEMAS[tipo]);

/** Filas por envío desde el navegador (bajo el límite de 1 MB de las acciones de servidor). */
export const FILAS_POR_ENVIO = 1500;

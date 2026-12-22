"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { leerNumero } from "@/lib/erp/calculadora";
import { almacenLiquidaciones, almacenPropuestas } from "@/lib/erp/datos";
import { cuentaPago, datosReparto, errorItem, FORMAS, limpiarItem, pendienteItem, PLANTILLAS_ITEM, repartirPago, saldoPorDescontar, type DatosItem } from "@/lib/erp/liquidaciones";
import { hoyChile } from "@/lib/erp/pipeline";
import { ufDelDia } from "@/lib/erp/uf";

export interface ResultadoAccion {
  ok: boolean;
  mensaje: string;
}

const no = (mensaje: string): ResultadoAccion => ({ ok: false, mensaje });
const uuid = z.uuid();
const persona = z.string().min(1).max(60);

/** Corre una acción solo para administradores y convierte los errores en un mensaje. */
async function comoAdmin(hacer: (autorId: string) => Promise<ResultadoAccion | string>): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return no("Solo un administrador ve y cambia las liquidaciones.");
  try {
    const r = await hacer(yo.id);
    if (typeof r !== "string") return r;
    refresh();
    return { ok: true, mensaje: r };
  } catch (e) {
    return no(e instanceof Error ? e.message : "No se pudo guardar.");
  }
}

async function nombres() {
  return new Map((await almacenPropuestas().reparto()).participantes.map((p) => [p.id, p.nombre]));
}

export async function guardarEquipo(encargoId: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  return comoAdmin(async () => {
    const leer = (k: string) => String(form.get(k) ?? "") || null;
    const a = { consultorA: leer("consultorA"), consultorB: leer("consultorB"), referidor: leer("referidor") };
    const validos = await nombres();
    if (!a.consultorA) return no("Elige al menos un consultor.");
    if ([a.consultorA, a.consultorB, a.referidor].some((x) => x && !validos.has(x))) return no("Esa persona ya no está entre los participantes.");
    if (a.consultorA === a.consultorB) return no("Los dos consultores no pueden ser la misma persona.");
    await almacenLiquidaciones().guardarAcuerdo(uuid.parse(encargoId), { ...a, consultorA: a.consultorA });
    return "Equipo guardado. Aplica a los próximos pagos.";
  });
}

const itemSchema = z.object({
  nombre: z.string().trim().min(1).max(300),
  forma: z.enum(FORMAS),
  moneda: z.enum(["UF", "CLP"]),
  valor: z.number().positive().max(1e11).nullable(),
  cuotas: z.number().int().nullable(),
  inicio: z.iso.date().nullable(),
  meses: z.number().int().min(1).max(120).nullable(),
  feePct: z.number().nullable(),
  descuentaExito: z.boolean(),
  pctConsultores: z.number().min(0).max(100),
  pctReferidor: z.number().min(0).max(100),
  consultorA: persona.nullable(),
  consultorB: persona.nullable(),
  pctConsultorA: z.number().int().nullable(),
});

export async function guardarItem(encargoId: string, itemId: string | null, datos: DatosItem): Promise<ResultadoAccion> {
  return comoAdmin(async () => {
    const d = itemSchema.safeParse(datos);
    if (!d.success) return no("Revisa el nombre, los montos y los porcentajes del ítem.");
    const encargo = uuid.parse(encargoId);
    const item = limpiarItem(d.data);
    const almacen = almacenLiquidaciones();
    const [[acuerdo], items, pagos, validos] = await Promise.all([almacen.acuerdos({ encargoId: encargo }), almacen.items({ encargoId: encargo }), almacen.pagos({ encargoId: encargo }), nombres()]);
    if ([item.consultorA, item.consultorB].some((x) => x && !validos.has(x))) return no("Esa persona ya no está entre los participantes.");
    const error = errorItem(item, acuerdo ?? null);
    if (error) return no(error);
    if (!itemId) {
      await almacen.crearItem(encargo, item);
      return "Ítem agregado.";
    }
    const previo = items.find((i) => i.id === itemId);
    if (!previo) return no("El ítem no existe.");
    if (pagos.some((p) => p.itemId === itemId)) {
      if (previo.forma !== item.forma || previo.moneda !== item.moneda) return no("Este ítem ya tiene pagos: no cambian su forma de cobro ni su moneda.");
      if (previo.descuentaExito !== item.descuentaExito && pagos.some((p) => p.descuento > 0)) return no("Ya hay una comisión de éxito calculada con estos descuentos.");
    }
    await almacen.actualizarItem(itemId, item);
    return "Ítem guardado.";
  });
}

export async function activarItem(id: string, activo: boolean): Promise<ResultadoAccion> {
  return comoAdmin(async () => {
    await almacenLiquidaciones().activarItem(uuid.parse(id), activo);
    return activo ? "Reabierto." : "Cerrado.";
  });
}

export async function borrarItem(id: string): Promise<ResultadoAccion> {
  return comoAdmin(async () => {
    await almacenLiquidaciones().borrarItem(uuid.parse(id));
    return "Borrado.";
  });
}

/** UF para prellenar el formulario: la del día, o la de Reparto si no se pudo consultar. Se puede corregir a mano. */
export async function cotizarUf(fecha: string): Promise<number | null> {
  await exigirEquipo();
  if (!z.iso.date().safeParse(fecha).success) return null;
  return (await ufDelDia(fecha)) ?? (await almacenPropuestas().reparto()).sueldos.valorUfClp;
}

const pagoSchema = z.object({
  itemId: uuid,
  cobroId: uuid.nullable(),
  fecha: z.iso.date(),
  monto: z.number().positive().max(1e13),
  ufValor: z.number().positive().max(1e6).nullable(),
  nota: z.string().trim().max(1000).transform((s) => s || null),
});

export async function registrarPago(encargoId: string, datos: z.input<typeof pagoSchema>): Promise<ResultadoAccion> {
  return comoAdmin(async () => {
    const d = pagoSchema.safeParse(datos);
    if (!d.success) return no("Revisa la fecha, el monto y el valor de la UF.");
    const { itemId, cobroId, fecha, monto, ufValor, nota } = d.data;
    if (fecha > hoyChile()) return no("El pago no puede tener fecha futura.");
    const encargo = uuid.parse(encargoId);
    const almacen = almacenLiquidaciones();
    const [[acuerdo], items, pagos, porId] = await Promise.all([almacen.acuerdos({ encargoId: encargo }), almacen.items({ encargoId: encargo }), almacen.pagos({ encargoId: encargo }), nombres()]);
    const item = items.find((i) => i.id === itemId);
    if (!acuerdo) return no("Define primero el equipo del encargo.");
    if (!item) return no("El ítem no existe.");
    const reparto = datosReparto(acuerdo, item);
    if (!reparto) return no("Edita el ítem y elige cómo se divide entre los dos consultores.");
    const enUf = item.forma !== "exito" && item.moneda === "UF";
    if (enUf && !ufValor) return no("Falta el valor de la UF.");
    if (item.forma === "unico" || item.forma === "cuotas") {
      const falta = pendienteItem(item, pagos, fecha) ?? 0;
      if (monto > falta + 0.005) return no(`De este ítem solo falta cobrar ${falta.toLocaleString("es-CL")} ${item.moneda}.`);
    }
    const c = cuentaPago(item, monto, ufValor, saldoPorDescontar(items, pagos));
    if (c.fee === null && c.neto <= 0) return no("El monto a repartir queda en cero.");
    await almacen.registrarPago({
      itemId,
      cobroId,
      fecha,
      monto,
      ufValor: enUf ? ufValor : null,
      neto: c.neto,
      descuento: c.descuento,
      nota,
      reparto: repartirPago(c.neto, reparto).map((l) => ({ ...l, beneficiario: l.participanteId ? (porId.get(l.participanteId) ?? "—") : null })),
    });
    return "Pago registrado y repartido.";
  });
}

export async function eliminarPago(id: string): Promise<ResultadoAccion> {
  return comoAdmin(async () => {
    await almacenLiquidaciones().eliminarPago(uuid.parse(id));
    return "Pago eliminado.";
  });
}

export async function pagarLiquidacion(id: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  return comoAdmin(async () => {
    const fecha = z.iso.date().safeParse(String(form.get("fecha") ?? ""));
    if (!fecha.success) return no("Falta la fecha.");
    await almacenLiquidaciones().pagarLiquidacion(uuid.parse(id), fecha.data);
    return "Pagado.";
  });
}

export async function deshacerLiquidacion(id: string): Promise<ResultadoAccion> {
  return comoAdmin(async () => {
    await almacenLiquidaciones().deshacerLiquidacion(uuid.parse(id));
    return "Volvió a pendiente.";
  });
}

export async function guardarValoresItem(_prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  return comoAdmin(async (autorId) => {
    const valoresItem: Record<string, number> = {};
    for (const p of PLANTILLAS_ITEM) {
      const texto = String(form.get(p.id) ?? "").trim();
      if (!texto) continue;
      const n = leerNumero(texto);
      if (n === null || n <= 0) return no(`Revisa el valor de "${p.nombre}".`);
      valoresItem[p.id] = n;
    }
    const almacen = almacenPropuestas();
    await almacen.guardarReparto({ ...(await almacen.reparto()), valoresItem }, autorId);
    return "Valores guardados.";
  });
}

"use server";

import { refresh } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { exigirEquipo } from "@/lib/auth";
import { feeExito, MONEDAS, planDeCobros } from "@/lib/erp/cobranza";
import { almacenEncargos, almacenErp, almacenLiquidaciones, almacenPropuestas } from "@/lib/erp/datos";
import { exitoPorAgendar, itemDePropuesta } from "@/lib/erp/liquidaciones";
import { hoyChile } from "@/lib/erp/pipeline";
import { ROLES, type EntradaCotizador } from "@/lib/erp/propuestas";

export interface ResultadoAccion {
  ok: boolean;
  mensaje: string;
}

const uuid = z.uuid();
const campo = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
const numero = (s: string) => (s === "" ? null : Number(s.replace(/\./g, "").replace(",", ".")));
const fallo = (e: unknown, defecto: string): ResultadoAccion => ({ ok: false, mensaje: e instanceof Error ? e.message : defecto });
const listo = (mensaje: string): ResultadoAccion => {
  refresh();
  return { ok: true, mensaje };
};

/**
 * Abre el encargo de una propuesta aceptada: agenda sus cobros (pagos únicos al inicio, una cuota por mes de cada
 * mensualidad), crea un ítem de cobro por línea, deja los pagos únicos como hitos, toma las horas del cotizador como presupuesto y, si la empresa
 * tiene una sola sala, la vincula para el fee de éxito.
 */
export async function abrirEncargo(propuestaId: string): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  const encargos = almacenEncargos();
  let id: string;
  try {
    const p = await almacenPropuestas().obtener(uuid.parse(propuestaId));
    if (!p) return { ok: false, mensaje: "Propuesta no encontrada." };
    if (p.estado !== "aceptada") return { ok: false, mensaje: "Solo se abre un encargo de una propuesta aceptada." };
    const existente = await encargos.porPropuesta(p.id);
    if (existente) redirect(`/erp/encargos/${existente}`);
    const inicio = hoyChile();
    const plan = planDeCobros(p.items, inicio);
    const salas = await encargos.salasDeEmpresa(p.empresaId);
    const cot = p.cotizador as EntradaCotizador | null;
    const horas = cot?.horas ? ROLES.reduce((s, r) => s + (Number(cot.horas[r]) || 0), 0) : 0;
    const ficha = await almacenErp().ficha(p.empresaId);
    id = await encargos.crear({
      empresaId: p.empresaId,
      propuestaId: p.id,
      salaId: plan.feeExitoPct !== null && salas.length === 1 ? salas[0].id : null,
      nombre: p.titulo,
      servicio: p.servicio,
      inicio,
      responsableId: ficha?.responsable?.id ?? yo.id,
      horasPresupuestadas: horas || null,
      feeExitoPct: plan.feeExitoPct,
      items: p.items.flatMap((i) => {
        const datos = itemDePropuesta(i, inicio);
        return datos ? [{ datos, cobros: planDeCobros([i], inicio).cobros }] : [];
      }),
      hitos: p.items.filter((i) => i.modalidad === "unico").map((i) => i.descripcion),
    });
  } catch (e) {
    unstable_rethrow(e); // deja pasar el redirect al encargo existente
    return fallo(e, "No se pudo abrir el encargo.");
  }
  redirect(`/erp/encargos/${id}`);
}

export async function crearEncargo(_prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  const d = z
    .object({ empresaId: uuid, nombre: z.string().min(1).max(300), inicio: z.iso.date() })
    .safeParse({ empresaId: campo(form, "empresaId"), nombre: campo(form, "nombre"), inicio: campo(form, "inicio") });
  if (!d.success) return { ok: false, mensaje: "Elige la empresa y escribe el nombre del encargo." };
  let id: string;
  try {
    id = await almacenEncargos().crear({
      ...d.data,
      propuestaId: null,
      salaId: null,
      servicio: null,
      responsableId: yo.id,
      horasPresupuestadas: null,
      feeExitoPct: null,
      items: [],
      hitos: [],
    });
  } catch (e) {
    return fallo(e, "No se pudo crear.");
  }
  redirect(`/erp/encargos/${id}`);
}

export async function guardarEncargo(id: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  await exigirEquipo();
  const d = z
    .object({
      estado: z.enum(["activo", "pausado", "terminado"]),
      salaId: z.union([uuid, z.literal("")]).transform((s) => s || null),
      responsableId: z.union([uuid, z.literal("demo"), z.literal("")]).transform((s) => s || null),
      horasPresupuestadas: z.number().min(0).max(100000).nullable(),
      fin: z.union([z.iso.date(), z.literal("")]).transform((s) => s || null),
      notas: z.string().max(5000).transform((s) => s || null),
    })
    .safeParse({
      estado: campo(form, "estado"),
      salaId: campo(form, "salaId"),
      responsableId: campo(form, "responsableId"),
      horasPresupuestadas: numero(campo(form, "horasPresupuestadas")),
      fin: campo(form, "fin"),
      notas: campo(form, "notas"),
    });
  if (!d.success) return { ok: false, mensaje: "Revisa los datos del encargo." };
  try {
    await almacenEncargos().actualizar(uuid.parse(id), d.data);
  } catch (e) {
    return fallo(e, "No se pudo guardar.");
  }
  return listo("Guardado.");
}

// ---------------------------------------------------------------------------
// Hitos y horas
// ---------------------------------------------------------------------------

export async function agregarHito(encargoId: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  await exigirEquipo();
  const nombre = campo(form, "nombre").slice(0, 300);
  const fecha = campo(form, "fecha");
  if (!nombre) return { ok: false, mensaje: "Escribe el hito." };
  await almacenEncargos().agregarHito(uuid.parse(encargoId), nombre, z.iso.date().safeParse(fecha).success ? fecha : null);
  return listo("Hito agregado.");
}

export async function marcarHito(hitoId: string, hecho: boolean) {
  await exigirEquipo();
  await almacenEncargos().marcarHito(uuid.parse(hitoId), hecho);
  refresh();
}

export async function borrarHito(hitoId: string) {
  await exigirEquipo();
  await almacenEncargos().borrarHito(uuid.parse(hitoId));
  refresh();
}

export async function registrarHoras(encargoId: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  await exigirEquipo();
  const d = z
    .object({ fecha: z.iso.date(), horas: z.number().gt(0).max(24), descripcion: z.string().max(1000).transform((s) => s || null) })
    .safeParse({ fecha: campo(form, "fecha"), horas: numero(campo(form, "horas")), descripcion: campo(form, "descripcion") });
  if (!d.success) return { ok: false, mensaje: "Las horas van entre 0 y 24, con fecha." };
  try {
    await almacenEncargos().registrarHoras(uuid.parse(encargoId), d.data);
  } catch (e) {
    return fallo(e, "No se pudo registrar.");
  }
  return listo("Horas registradas.");
}

export async function borrarHoras(id: string): Promise<ResultadoAccion> {
  await exigirEquipo();
  try {
    await almacenEncargos().borrarHoras(uuid.parse(id));
  } catch (e) {
    return fallo(e, "Solo puedes borrar tus propias horas.");
  }
  return listo("Borrado.");
}

// ---------------------------------------------------------------------------
// Cobros
// ---------------------------------------------------------------------------

export async function crearCobro(encargoId: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  await exigirEquipo();
  const d = z
    .object({ concepto: z.string().min(1).max(300), moneda: z.enum(MONEDAS), monto: z.number().gt(0).max(1e13), vence: z.iso.date() })
    .safeParse({ concepto: campo(form, "concepto"), moneda: campo(form, "moneda"), monto: numero(campo(form, "monto")), vence: campo(form, "vence") });
  if (!d.success) return { ok: false, mensaje: "El cobro necesita concepto, monto y fecha." };
  const almacen = almacenEncargos();
  const encargo = uuid.parse(encargoId);
  const itemId = campo(form, "itemId");
  const item = itemId ? (await almacenLiquidaciones().items({ encargoId: encargo })).find((i) => i.id === itemId) : null;
  if (itemId && !item) return { ok: false, mensaje: "El ítem no existe." };
  if (item?.forma === "exito") return { ok: false, mensaje: "La comisión de éxito se agenda con lo cerrado en la ronda, o se registra al recibir el pago." };
  if (item && item.moneda !== d.data.moneda) return { ok: false, mensaje: `Ese ítem se cobra en ${item.moneda}.` };
  await almacen.crearCobro(encargo, { ...d.data, origen: item ? (item.forma === "mensual" ? "mensual" : "unico") : "otro", itemId: item?.id ?? null });
  return listo("Cobro agregado.");
}

/**
 * Agenda el fee de éxito sobre lo cerrado en la ronda de la sala, descontando lo ya cobrado por éxito. Si el encargo tiene
 * un ítem de éxito, usa su porcentaje y rebaja también lo pagado por los ítems que se descuentan.
 */
export async function cobrarExito(encargoId: string): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  const almacen = almacenEncargos();
  const e = await almacen.obtener(uuid.parse(encargoId));
  if (!e) return { ok: false, mensaje: "Encargo no encontrado." };
  const items = await almacenLiquidaciones().items({ encargoId: e.id });
  const item = items.find((i) => i.forma === "exito" && i.activo);
  if (item && e.ronda) {
    if (yo.rol !== "admin") return { ok: false, mensaje: "Este fee se reparte: lo agenda un administrador." };
    if (e.ronda.moneda !== "CLP") return { ok: false, mensaje: "La ronda no está en pesos: registra el pago en pesos cuando llegue." };
    const pagos = await almacenLiquidaciones().pagos({ encargoId: e.id });
    const f = exitoPorAgendar(e.ronda.cerrado, item, items, pagos, e.cobros);
    if (f.agendado) return { ok: false, mensaje: "Ya hay un cobro de éxito abierto. Regístralo o anúlalo antes de agendar otro." };
    if (f.base <= 0) return { ok: false, mensaje: "No hay capital cerrado nuevo sobre el cual cobrar." };
    if (f.neto <= 0) return { ok: false, mensaje: "Lo ya pagado cubre toda la comisión: registra el pago por el monto cerrado para dejarla en cero." };
    await almacen.crearCobro(e.id, {
      concepto: `Fee de éxito ${item.feePct}% sobre lo cerrado en "${e.ronda.salaNombre}"`,
      origen: "exito",
      moneda: "CLP",
      monto: f.neto,
      vence: hoyChile(),
      baseExito: f.base,
      pctExito: item.feePct,
      itemId: item.id,
    });
    return listo("Fee de éxito agendado.");
  }
  if (!e.ronda || e.feeExitoPct === null) return { ok: false, mensaje: "El encargo no tiene sala ni fee de éxito." };
  const ya = e.cobros.filter((c) => c.origen === "exito" && c.estado !== "anulado").reduce((s, c) => s + c.monto, 0);
  const f = feeExito(e.ronda.cerrado, e.feeExitoPct, ya);
  if (f.pendiente <= 0) return { ok: false, mensaje: "No hay capital cerrado nuevo sobre el cual cobrar." };
  await almacen.crearCobro(e.id, {
    concepto: `Fee de éxito ${e.feeExitoPct}% sobre lo cerrado en "${e.ronda.salaNombre}"`,
    origen: "exito",
    moneda: e.ronda.moneda,
    monto: f.pendiente,
    vence: hoyChile(),
    baseExito: e.ronda.cerrado,
    pctExito: e.feeExitoPct,
  });
  return listo("Fee de éxito agendado.");
}

export async function facturarCobro(id: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  await exigirEquipo();
  const folio = campo(form, "folio").slice(0, 30);
  const fecha = campo(form, "fecha") || hoyChile();
  if (!folio) return { ok: false, mensaje: "Escribe el folio de la factura del SII." };
  try {
    await almacenEncargos().facturarCobro(uuid.parse(id), folio, z.iso.date().parse(fecha));
  } catch (e) {
    return fallo(e, "No se pudo.");
  }
  return listo("Facturado.");
}

export async function pagarCobro(id: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  await exigirEquipo();
  const fecha = campo(form, "fecha") || hoyChile();
  try {
    await almacenEncargos().pagarCobro(uuid.parse(id), z.iso.date().parse(fecha));
  } catch (e) {
    return fallo(e, "No se pudo.");
  }
  return listo("Pagado.");
}

export async function anularCobro(id: string): Promise<ResultadoAccion> {
  await exigirEquipo();
  try {
    await almacenEncargos().anularCobro(uuid.parse(id));
  } catch (e) {
    return fallo(e, "No se pudo anular.");
  }
  return listo("Anulado.");
}

export async function borrarCobro(id: string): Promise<ResultadoAccion> {
  await exigirEquipo();
  try {
    await almacenEncargos().borrarCobro(uuid.parse(id));
  } catch (e) {
    if (e instanceof Error && e.message.includes("foreign key")) return { ok: false, mensaje: "El cobro tiene pagos registrados: elimínalos primero en el encargo." };
    return fallo(e, "Solo se borran cobros pendientes.");
  }
  return listo("Borrado.");
}

"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { exigirEquipo } from "@/lib/auth";
import { leerNumero } from "@/lib/erp/calculadora";
import { almacenLiquidaciones, almacenPropuestas } from "@/lib/erp/datos";
import { MONEDAS } from "@/lib/erp/cobranza";
import { asignacionSchema, configRepartoSchema, LIBERADA, MODELOS, participanteSchema, TIPOS_PARTICIPANTE, type Parte } from "@/lib/erp/reparto";

export interface ResultadoAccion {
  ok: boolean;
  mensaje: string;
}

const SOLO_ADMIN: ResultadoAccion = { ok: false, mensaje: "Solo un administrador cambia los supuestos del reparto." };
const fallo = (e: unknown, defecto: string): ResultadoAccion => ({ ok: false, mensaje: e instanceof Error ? e.message : defecto });
const numero = (v: FormDataEntryValue | null) => leerNumero(String(v ?? "")) ?? (String(v ?? "").trim() === "" ? 0 : NaN);

export async function guardarSupuestosReparto(_prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return SOLO_ADMIN;
  const elegido = String(form.get("modelo") ?? "");
  const modelo =
    elegido in MODELOS
      ? [...MODELOS[elegido as keyof typeof MODELOS].pct]
      : ["venta", "basal", "reinversion", "ejecucion"].map((k) => numero(form.get(`pct_${k}`)));
  const liberada = String(form.get("liberada") ?? "");
  try {
    const almacen = almacenPropuestas();
    const cfg = await almacen.reparto();
    const d = configRepartoSchema.safeParse({
      ...cfg,
      modelo,
      liberada: (LIBERADA as readonly string[]).includes(liberada) ? liberada : cfg.liberada,
      exitoConVenta: form.get("exitoConVenta") === "si",
    });
    if (!d.success) return { ok: false, mensaje: "Los cuatro porcentajes deben sumar exactamente 100%." };
    await almacen.guardarReparto(d.data, yo.id);
    refresh();
    return { ok: true, mensaje: "Supuestos guardados." };
  } catch (e) {
    return fallo(e, "No se pudo guardar.");
  }
}

/** Crea o actualiza un participante (si el formulario trae `id`, lo reemplaza). */
export async function guardarParticipante(_prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return SOLO_ADMIN;
  const id = String(form.get("id") ?? "").trim() || randomUUID();
  const tipo = String(form.get("tipo") ?? "");
  const d = participanteSchema.safeParse({
    id,
    nombre: String(form.get("nombre") ?? ""),
    tipo: (TIPOS_PARTICIPANTE as readonly string[]).includes(tipo) ? tipo : "socio",
    propiedadPct: numero(form.get("propiedadPct")),
  });
  if (!d.success) return { ok: false, mensaje: "Revisa los valores: nombre obligatorio y propiedad entre 0 y 100%." };
  try {
    const almacen = almacenPropuestas();
    const cfg = await almacen.reparto();
    const existe = cfg.participantes.some((p) => p.id === id);
    const participantes = existe ? cfg.participantes.map((p) => (p.id === id ? d.data : p)) : [...cfg.participantes, d.data];
    if (participantes.reduce((s, p) => s + p.propiedadPct, 0) > 100 + 1e-6) return { ok: false, mensaje: "La propiedad de todos suma más de 100%." };
    await almacen.guardarReparto({ ...cfg, participantes }, yo.id);
    refresh();
    return { ok: true, mensaje: existe ? "Participante actualizado." : "Participante agregado." };
  } catch (e) {
    return fallo(e, "No se pudo guardar.");
  }
}

export async function borrarParticipante(id: string): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return SOLO_ADMIN;
  try {
    const almacen = almacenPropuestas();
    const cfg = await almacen.reparto();
    const usado = Object.values(cfg.encargos).some((a) => [...a.venta, ...a.ejecucion, ...a.terceros].some((x) => x.participanteId === id && x.pct > 0));
    if (usado) return { ok: false, mensaje: "Tiene porcentajes en algún encargo. Quítaselos antes de borrarlo." };
    const liquidaciones = almacenLiquidaciones();
    const [acuerdos, items, pagos] = await Promise.all([liquidaciones.acuerdos({}), liquidaciones.items({}), liquidaciones.pagos({})]);
    const enEncargos =
      acuerdos.some((a) => [a.consultorA, a.consultorB, a.referidor].includes(id)) ||
      items.some((i) => i.consultorA === id || i.consultorB === id) ||
      pagos.some((p) => p.liquidaciones.some((l) => l.participanteId === id));
    if (enEncargos) return { ok: false, mensaje: "Está en el equipo o en los pagos de algún encargo, así que no se puede borrar." };
    await almacen.guardarReparto({ ...cfg, participantes: cfg.participantes.filter((p) => p.id !== id) }, yo.id);
    refresh();
    return { ok: true, mensaje: "Participante borrado." };
  } catch (e) {
    return fallo(e, "No se pudo borrar.");
  }
}

/** Guarda quién vendió, quién ejecuta, los terceros y el costo externo de un encargo. */
export async function guardarAsignacion(encargoId: string, _prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return SOLO_ADMIN;
  try {
    const almacen = almacenPropuestas();
    const cfg = await almacen.reparto();
    const partes = (prefijo: string): Parte[] =>
      cfg.participantes.map((p) => ({ participanteId: p.id, pct: numero(form.get(`${prefijo}_${p.id}`)) })).filter((x) => x.pct !== 0);
    const moneda = String(form.get("monedaCosto") ?? "UF");
    const d = asignacionSchema.safeParse({
      venta: partes("venta"),
      ejecucion: partes("ejecucion"),
      terceros: partes("terceros"),
      costoExterno: numero(form.get("costoExterno")),
      monedaCosto: (MONEDAS as readonly string[]).includes(moneda) ? moneda : "UF",
      todoBasal: form.get("todoBasal") === "si",
    });
    if (!d.success) return { ok: false, mensaje: "Revisa los valores: porcentajes entre 0 y 100 y costo positivo." };
    const suma = (l: Parte[]) => l.reduce((s, x) => s + x.pct, 0);
    if (suma(d.data.venta) > 100 + 1e-6 || suma(d.data.ejecucion) > 100 + 1e-6) return { ok: false, mensaje: "La venta y la ejecución no pueden pasar de 100% cada una." };
    if (suma(d.data.terceros) > 100 + 1e-6) return { ok: false, mensaje: "Los terceros no pueden pasar de 100%." };
    await almacen.guardarReparto({ ...cfg, encargos: { ...cfg.encargos, [encargoId]: d.data } }, yo.id);
    refresh();
    return { ok: true, mensaje: "Reparto del encargo guardado." };
  } catch (e) {
    return fallo(e, "No se pudo guardar.");
  }
}

/** Gastos fijos, sueldo buscado por socio, retención de la boleta y valor de la UF. */
export async function guardarSueldos(_prev: ResultadoAccion | null, form: FormData): Promise<ResultadoAccion> {
  const yo = await exigirEquipo();
  if (yo.rol !== "admin") return SOLO_ADMIN;
  const uf = numero(form.get("valorUfClp"));
  try {
    const almacen = almacenPropuestas();
    const cfg = await almacen.reparto();
    const d = configRepartoSchema.shape.sueldos.safeParse({
      gastosFijosClp: numero(form.get("gastosFijosClp")),
      sueldoBrutoClp: numero(form.get("sueldoBrutoClp")),
      retencionPct: numero(form.get("retencionPct")),
      valorUfClp: uf > 0 ? uf : null,
    });
    if (!d.success) return { ok: false, mensaje: "Revisa los valores: montos en pesos positivos y retención entre 0 y 50%." };
    await almacen.guardarReparto({ ...cfg, sueldos: d.data }, yo.id);
    refresh();
    return { ok: true, mensaje: "Guardado." };
  } catch (e) {
    return fallo(e, "No se pudo guardar.");
  }
}
